import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BackupError } from '../domain/errors.js';
import { sha256 } from '../domain/identity.js';
import { ensurePrivateDirectory } from '../runtime/atomic.js';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { canonicalJson } from '../config/load.js';

export interface ArchiveManifest {
  schema: 'isy.archive.package/v1'; package_id: string; tenant_id: string; entity_id: string;
  generation: number; predecessor_root: string | null; metadata: Record<string, unknown>;
  objects: Array<{ name: string; sha256: string; bytes: number }>;
}

export interface ArchiveReceipt {
  schema: 'isy.archive.commit-receipt/v1'; tenant_id: string; package_id: string;
  root: string; committed_at: string; object_count: number; bytes: number;
}

const validator = new Ajv2020({ allErrors: true, strict: true }).compile<ArchiveManifest>(
  JSON.parse(fs.readFileSync(new URL('../../schemas/archive/package-v1.schema.json', import.meta.url), 'utf8')));

function archiveError(code: string, message: string): BackupError {
  return new BackupError(code, 6, message, 'archive');
}

export function archiveId(value: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u.test(value)) throw archiveError('ARCHIVE_ID_INVALID', 'archive identifier is invalid');
  return value;
}

function digest(value: string): string {
  if (!/^[a-f0-9]{64}$/u.test(value)) throw archiveError('ARCHIVE_HASH_INVALID', 'archive content hash is invalid');
  return value;
}

function privateDirectory(directory: string): void {
  if (fs.existsSync(directory) && fs.lstatSync(directory).isSymbolicLink()) throw archiveError('ARCHIVE_PATH_INVALID', 'archive directory must not be a symlink');
  ensurePrivateDirectory(directory);
}

/** Publish without replacing a committed file, with a durable directory entry. */
function publishExclusive(file: string, content: Buffer): boolean {
  const temporary = path.join(path.dirname(file), '.' + crypto.randomUUID() + '.incoming');
  const descriptor = fs.openSync(temporary, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY, 0o600);
  try {
    fs.writeFileSync(descriptor, content); fs.fsyncSync(descriptor);
  } finally { fs.closeSync(descriptor); }
  try {
    try { fs.linkSync(temporary, file); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false; throw error; }
    const directory = fs.openSync(path.dirname(file), fs.constants.O_RDONLY);
    try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
    return true;
  } finally { fs.unlinkSync(temporary); }
}

export class ArchiveStore {
  constructor(readonly root: string) {
    if (!path.isAbsolute(root)) throw archiveError('ARCHIVE_PATH_INVALID', 'archive root must be absolute');
    privateDirectory(root);
    privateDirectory(path.join(root, 'tenants'));
  }

  #tenant(tenantId: string): string {
    return path.join(this.root, 'tenants', archiveId(tenantId));
  }

  putBlob(tenantId: string, bytes: Buffer, expectedHash?: string): { sha256: string; bytes: number } {
    const hash = sha256(bytes);
    if (expectedHash !== undefined && digest(expectedHash) !== hash) throw archiveError('ARCHIVE_HASH_MISMATCH', 'archive upload does not match the expected hash');
    const tenant = this.#tenant(tenantId);
    privateDirectory(tenant);
    const directory = path.join(tenant, 'blobs');
    privateDirectory(directory);
    const file = path.join(directory, hash);
    publishExclusive(file, bytes);
    const stored = this.readBlob(tenantId, hash);
    if (stored.length !== bytes.length) throw archiveError('ARCHIVE_INTEGRITY_FAILED', 'archive byte count is inconsistent');
    return { sha256: hash, bytes: bytes.length };
  }

  readBlob(tenantId: string, hash: string): Buffer {
    const file = path.join(this.#tenant(tenantId), 'blobs', digest(hash));
    let value: Buffer;
    try {
      const stat = fs.lstatSync(file);
      if (!stat.isFile() || stat.isSymbolicLink()) throw archiveError('ARCHIVE_PATH_INVALID', 'archive blob must be a regular file');
      value = fs.readFileSync(file);
    } catch (error) {
      if (error instanceof BackupError) throw error;
      throw archiveError('ARCHIVE_CONTENT_UNAVAILABLE', 'required archive content is unavailable');
    }
    if (sha256(value) !== hash) throw archiveError('ARCHIVE_INTEGRITY_FAILED', 'archive content hash verification failed');
    return value;
  }

  commitPackage(value: unknown): ArchiveReceipt {
    if (!validator(value)) throw archiveError('ARCHIVE_MANIFEST_INVALID', 'archive package schema is invalid');
    const manifest = value;
    const names = new Set<string>();
    for (const object of manifest.objects) {
      if (names.has(object.name)) throw archiveError('ARCHIVE_MANIFEST_INVALID', 'archive logical object names must be unique');
      names.add(object.name);
      if (this.readBlob(manifest.tenant_id, object.sha256).length !== object.bytes) throw archiveError('ARCHIVE_INTEGRITY_FAILED', 'archive object size does not match');
    }
    if (manifest.predecessor_root !== null && !this.listPackages(manifest.tenant_id, manifest.entity_id).some(item => item.receipt.root === manifest.predecessor_root)) {
      throw archiveError('ARCHIVE_PREDECESSOR_UNAVAILABLE', 'archive predecessor is unavailable for this entity');
    }
    const root = sha256(canonicalJson(manifest));
    const receipt: ArchiveReceipt = { schema: 'isy.archive.commit-receipt/v1', tenant_id: manifest.tenant_id,
      package_id: manifest.package_id, root, committed_at: new Date().toISOString(),
      object_count: manifest.objects.length, bytes: manifest.objects.reduce((total, object) => total + object.bytes, 0) };
    const directory = path.join(this.#tenant(manifest.tenant_id), 'packages');
    privateDirectory(directory);
    const file = path.join(directory, archiveId(manifest.package_id) + '.json');
    if (publishExclusive(file, Buffer.from(JSON.stringify({ manifest, receipt })))) return receipt;
    const previous = this.readPackage(manifest.tenant_id, manifest.package_id);
    if (previous.receipt.root !== root) throw archiveError('ARCHIVE_PACKAGE_CONFLICT', 'archive package identity already has different content');
    return previous.receipt;
  }

  readPackage(tenantId: string, packageId: string, verifyContent = true): { manifest: ArchiveManifest; receipt: ArchiveReceipt } {
    const file = path.join(this.#tenant(tenantId), 'packages', archiveId(packageId) + '.json');
    let stored: { manifest: ArchiveManifest; receipt: ArchiveReceipt };
    try {
      if (fs.lstatSync(file).isSymbolicLink()) throw archiveError('ARCHIVE_PATH_INVALID', 'archive package must be a regular file');
      stored = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      if (error instanceof BackupError) throw error;
      throw archiveError('ARCHIVE_PACKAGE_UNAVAILABLE', 'archive package is unavailable');
    }
    if (!validator(stored.manifest) || stored.manifest.tenant_id !== tenantId || stored.manifest.package_id !== packageId
      || stored.receipt?.root !== sha256(canonicalJson(stored.manifest))) {
      throw archiveError('ARCHIVE_INTEGRITY_FAILED', 'archive package manifest verification failed');
    }
    if (verifyContent) for (const object of stored.manifest.objects) {
      if (this.readBlob(tenantId, object.sha256).length !== object.bytes) throw archiveError('ARCHIVE_INTEGRITY_FAILED', 'archive object size verification failed');
    }
    return stored;
  }

  listPackages(tenantId: string, entityId?: string): Array<{ manifest: ArchiveManifest; receipt: ArchiveReceipt }> {
    const directory = path.join(this.#tenant(tenantId), 'packages');
    if (!fs.existsSync(directory)) return [];
    if (entityId !== undefined) archiveId(entityId);
    return fs.readdirSync(directory).filter(name => name.endsWith('.json')).map(name => this.readPackage(tenantId, name.slice(0, -5), false))
      .filter(item => entityId === undefined || item.manifest.entity_id === entityId)
      .sort((a, b) => a.manifest.generation - b.manifest.generation || a.manifest.package_id.localeCompare(b.manifest.package_id));
  }

  recordAudit(event: { event_id: string }): void {
    const directory = path.join(this.root, 'audit');
    privateDirectory(directory);
    publishExclusive(path.join(directory, archiveId(event.event_id) + '.json'), Buffer.from(canonicalJson(event)));
  }

  summary(): { package_count: number; tenant_count: number; bytes: number } {
    let packageCount = 0; let tenantCount = 0; let bytes = 0;
    for (const tenant of fs.readdirSync(path.join(this.root, 'tenants'), { withFileTypes: true })) {
      if (!tenant.isDirectory()) continue;
      const packages = this.listPackages(tenant.name);
      if (packages.length) tenantCount += 1;
      packageCount += packages.length;
      const blobs = new Map<string, number>();
      for (const item of packages) for (const blob of item.manifest.objects) blobs.set(blob.sha256, blob.bytes);
      bytes += [...blobs.values()].reduce((sum, value) => sum + value, 0);
    }
    return { package_count: packageCount, tenant_count: tenantCount, bytes };
  }
}
