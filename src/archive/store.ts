import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BackupError } from '../domain/errors.js';
import { sha256 } from '../domain/identity.js';
import { ensurePrivateDirectory } from '../runtime/atomic.js';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { canonicalJson } from '../config/load.js';
import { ArchiveMetadataIndex, type PackagePosition } from './metadataIndex.js';
import { UploadOwnership, type UploadOwner } from './uploadOwnership.js';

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
function publishExclusive(file: string, content: Buffer, stagingDirectory = path.dirname(file)): boolean {
  const temporary = path.join(stagingDirectory, '.' + crypto.randomUUID() + '.incoming');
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
  constructor(readonly root: string, readonly clock: () => number = Date.now) {
    if (!path.isAbsolute(root)) throw archiveError('ARCHIVE_PATH_INVALID', 'archive root must be absolute');
    privateDirectory(root);
    privateDirectory(path.join(root, 'tenants'));
  }

  #tenant(tenantId: string): string {
    return path.join(this.root, 'tenants', archiveId(tenantId));
  }

  #index(tenantId: string): ArchiveMetadataIndex {
    const directory = this.#tenant(tenantId);
    privateDirectory(directory);
    return new ArchiveMetadataIndex(directory, id => this.readPackage(tenantId, id, false));
  }

  beginUpload(tenantId: string, owner: UploadOwner): { schema: 'isy.archive.upload/v1'; upload_id: string; expires_at: string } {
    archiveId(owner.uploadId); archiveId(owner.clientId);
    const index = this.#index(tenantId), uploads = new UploadOwnership(this.#tenant(tenantId));
    const expires = index.transaction(() => uploads.transaction(database => uploads.begin(database, owner, this.clock())));
    return { schema: 'isy.archive.upload/v1', upload_id: owner.uploadId, expires_at: new Date(expires).toISOString() };
  }

  putBlob(tenantId: string, bytes: Buffer, expectedHash?: string, owner?: UploadOwner): { sha256: string; bytes: number } {
    const hash = sha256(bytes);
    if (expectedHash !== undefined && digest(expectedHash) !== hash) throw archiveError('ARCHIVE_HASH_MISMATCH', 'archive upload does not match the expected hash');
    const tenant = this.#tenant(tenantId);
    privateDirectory(tenant);
    const directory = path.join(tenant, 'blobs');
    privateDirectory(directory);
    const file = path.join(directory, hash);
    const index = this.#index(tenantId), uploads = new UploadOwnership(tenant);
    return index.transaction(committed => {
      // Commit the ownership witness before publishing bytes. A crash may leave
      // an empty witness; it must never leave a known v2 upload unclassified.
      if (!committed.prepare('SELECT 1 FROM blob_owner WHERE sha256=? LIMIT 1').get(hash)) {
        uploads.transaction(database => uploads.record(database, owner, hash, bytes.length, this.clock()));
      } else if (owner) {
        uploads.transaction(database => uploads.requireActive(database, owner, this.clock()));
      }
      const staging = owner ? path.join(tenant, 'staging', archiveId(owner.uploadId)) : directory;
      privateDirectory(staging);
      publishExclusive(file, bytes, staging);
      const stored = this.readBlob(tenantId, hash);
      if (stored.length !== bytes.length) throw archiveError('ARCHIVE_INTEGRITY_FAILED', 'archive byte count is inconsistent');
      return { sha256: hash, bytes: bytes.length };
    });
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

  commitPackage(value: unknown, owner?: UploadOwner): ArchiveReceipt {
    if (!validator(value)) throw archiveError('ARCHIVE_MANIFEST_INVALID', 'archive package schema is invalid');
    const manifest = value;
    const names = new Set<string>();
    for (const object of manifest.objects) {
      if (names.has(object.name)) throw archiveError('ARCHIVE_MANIFEST_INVALID', 'archive logical object names must be unique');
      names.add(object.name);
    }
    const root = sha256(canonicalJson(manifest));
    const receipt: ArchiveReceipt = { schema: 'isy.archive.commit-receipt/v1', tenant_id: manifest.tenant_id,
      package_id: manifest.package_id, root, committed_at: new Date().toISOString(),
      object_count: manifest.objects.length, bytes: manifest.objects.reduce((total, object) => total + object.bytes, 0) };
    const directory = path.join(this.#tenant(manifest.tenant_id), 'packages');
    privateDirectory(directory);
    const file = path.join(directory, archiveId(manifest.package_id) + '.json');
    const index = this.#index(manifest.tenant_id);
    return index.transaction(database => {
      // Publication and collection share this fence, including legacy commits.
      for (const object of manifest.objects) {
        if (this.readBlob(manifest.tenant_id, object.sha256).length !== object.bytes) throw archiveError('ARCHIVE_INTEGRITY_FAILED', 'archive object size does not match');
      }
      // Exact committed retries remain valid after an upload lease expires.
      if (owner && !database.prepare('SELECT 1 FROM package WHERE package_id=? AND root=?').get(manifest.package_id, root)) {
        const uploads = new UploadOwnership(this.#tenant(manifest.tenant_id));
        uploads.transaction(ownership => {
          uploads.requireActive(ownership, owner, this.clock());
          for (const object of manifest.objects) {
            if (!database.prepare('SELECT 1 FROM blob_owner WHERE sha256=? LIMIT 1').get(object.sha256) &&
                !ownership.prepare('SELECT 1 FROM upload_blob WHERE upload_id=? AND sha256=?').get(owner.uploadId, object.sha256)) {
              throw archiveError('ARCHIVE_UPLOAD_NOT_ACTIVE', 'archive object has no matching upload owner');
            }
          }
        });
      }
      if (manifest.predecessor_root !== null && !database.prepare('SELECT 1 FROM package WHERE entity_id=? AND root=?').get(manifest.entity_id, manifest.predecessor_root)) {
        throw archiveError('ARCHIVE_PREDECESSOR_UNAVAILABLE', 'archive predecessor is unavailable for this entity');
      }
      const created = publishExclusive(file, Buffer.from(JSON.stringify({ manifest, receipt })));
      const stored = created ? { manifest, receipt } : this.readPackage(manifest.tenant_id, manifest.package_id);
      if (stored.receipt.root !== root) throw archiveError('ARCHIVE_PACKAGE_CONFLICT', 'archive package identity already has different content');
      index.add(database, stored); index.markCurrent(database);
      const uploads = new UploadOwnership(this.#tenant(manifest.tenant_id));
      uploads.transaction(ownership => {
        for (const object of manifest.objects) ownership.prepare('DELETE FROM staged_blob WHERE sha256=?').run(object.sha256);
      });
      return stored.receipt;
    });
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
    if (entityId !== undefined) archiveId(entityId);
    const index = this.#index(tenantId);
    return index.transaction(database => index.page(database, { ...(entityId ? { entityId } : {}), after: null, limit: -1 })
      .map(id => this.readPackage(tenantId, id, false)));
  }

  packagePage(tenantId: string, { entityId, after = null, limit = 100 }: { entityId?: string; after?: string | PackagePosition | null; limit?: number } = {}) {
    if (entityId !== undefined) archiveId(entityId);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw archiveError('ARCHIVE_QUERY_INVALID', 'archive page limit is invalid');
    let position: PackagePosition | null = null;
    if (typeof after === 'string') {
      const selected = this.readPackage(tenantId, after, false);
      if (entityId !== undefined && selected.manifest.entity_id !== entityId) throw archiveError('ARCHIVE_QUERY_INVALID', 'archive cursor is outside the selected entity');
      position = { generation: selected.manifest.generation, packageId: after };
    } else position = after;
    const index = this.#index(tenantId);
    return index.transaction(database => {
      const ids = index.page(database, { ...(entityId ? { entityId } : {}), after: position, limit: limit + 1 });
      const packages = ids.slice(0, limit).map(id => this.readPackage(tenantId, id, false));
      return { packages, next: ids.length > limit ? packages.at(-1)!.manifest.package_id : null };
    });
  }

  ownsBlob(tenantId: string, hash: string): boolean {
    digest(hash);
    return this.#index(tenantId).transaction(database => {
      const owner = database.prepare('SELECT package_id FROM blob_owner WHERE sha256=? LIMIT 1').get(hash);
      if (!owner) return false;
      const item = this.readPackage(tenantId, String(owner.package_id), false);
      if (!item.manifest.objects.some(object => object.sha256 === hash)) throw archiveError('ARCHIVE_INTEGRITY_FAILED', 'indexed blob ownership differs from its manifest');
      return true;
    });
  }

  collectAbandonedUploads(tenantId: string, limit = 100): { removed_blobs: number; removed_bytes: number; expired_uploads: number } {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw archiveError('ARCHIVE_QUERY_INVALID', 'collection limit is invalid');
    const tenant = this.#tenant(tenantId), index = this.#index(tenantId), uploads = new UploadOwnership(tenant);
    return index.transaction(permanent => uploads.transaction(ownership => {
      const now = this.clock(); let removedBlobs = 0, removedBytes = 0;
      const candidates = ownership.prepare(`SELECT sha256,bytes FROM staged_blob blob WHERE legacy_hold=0 AND NOT EXISTS
        (SELECT 1 FROM upload_blob link JOIN upload owner USING(upload_id) WHERE link.sha256=blob.sha256 AND owner.expires_at>?)
        ORDER BY sha256 LIMIT ?`).all(now, limit);
      for (const row of candidates) {
        const hash = digest(String(row.sha256));
        if (!permanent.prepare('SELECT 1 FROM blob_owner WHERE sha256=? LIMIT 1').get(hash)) {
          const file = path.join(tenant, 'blobs', hash);
          if (fs.existsSync(file)) {
            const stat = fs.lstatSync(file);
            if (!stat.isFile() || stat.isSymbolicLink()) throw archiveError('ARCHIVE_PATH_INVALID', 'staged content must be a regular file');
            fs.unlinkSync(file); removedBlobs++; removedBytes += stat.size;
          }
        }
        ownership.prepare('DELETE FROM staged_blob WHERE sha256=?').run(hash);
      }
      const expired = ownership.prepare('SELECT upload_id FROM upload WHERE expires_at<=? ORDER BY expires_at,upload_id LIMIT ?').all(now, limit);
      for (const row of expired) {
        const directory = path.join(tenant, 'staging', archiveId(String(row.upload_id)));
        if (fs.existsSync(directory)) {
          if (fs.lstatSync(directory).isSymbolicLink()) throw archiveError('ARCHIVE_PATH_INVALID', 'upload staging must not be a symlink');
          fs.rmSync(directory, { recursive: true });
        }
        ownership.prepare('DELETE FROM upload WHERE upload_id=?').run(String(row.upload_id));
      }
      return { removed_blobs: removedBlobs, removed_bytes: removedBytes, expired_uploads: expired.length };
    }));
  }

  storageUsage(tenantId: string): { committed_bytes: number; uncommitted_bytes: number; staging_bytes: number } {
    const tenant = this.#tenant(tenantId), index = this.#index(tenantId);
    return index.transaction(database => {
      let committed = 0, uncommitted = 0, staging = 0;
      const directory = path.join(tenant, 'blobs');
      if (fs.existsSync(directory)) for (const name of fs.readdirSync(directory)) {
        if (!/^[a-f0-9]{64}$/u.test(name) && !/^\..+\.incoming$/u.test(name)) continue;
        const stat = fs.lstatSync(path.join(directory, name));
        if (!stat.isFile() || stat.isSymbolicLink()) throw archiveError('ARCHIVE_PATH_INVALID', 'blob inventory requires regular files');
        if (name.startsWith('.')) staging += stat.size;
        else if (database.prepare('SELECT 1 FROM blob_owner WHERE sha256=? LIMIT 1').get(name)) committed += stat.size;
        else uncommitted += stat.size;
      }
      const stagingRoot = path.join(tenant, 'staging');
      if (fs.existsSync(stagingRoot)) for (const owner of fs.readdirSync(stagingRoot, { withFileTypes: true })) {
        if (!owner.isDirectory() || owner.isSymbolicLink()) throw archiveError('ARCHIVE_PATH_INVALID', 'staging inventory requires owned directories');
        for (const name of fs.readdirSync(path.join(stagingRoot, owner.name))) {
          const stat = fs.lstatSync(path.join(stagingRoot, owner.name, name));
          if (!stat.isFile() || stat.isSymbolicLink()) throw archiveError('ARCHIVE_PATH_INVALID', 'staging inventory requires regular files');
          staging += stat.size;
        }
      }
      return { committed_bytes: committed, uncommitted_bytes: uncommitted, staging_bytes: staging };
    });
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
      const summary = this.#index(tenant.name).transaction(database => ({
        count: Number(database.prepare('SELECT count(*) AS count FROM package').get()!.count),
        bytes: Number(database.prepare('SELECT COALESCE(sum(bytes),0) AS bytes FROM (SELECT sha256,max(bytes) AS bytes FROM blob_owner GROUP BY sha256)').get()!.bytes)
      }));
      if (summary.count) tenantCount += 1;
      packageCount += summary.count;
      bytes += summary.bytes;
    }
    return { package_count: packageCount, tenant_count: tenantCount, bytes };
  }
}
