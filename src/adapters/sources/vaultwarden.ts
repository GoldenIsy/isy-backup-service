import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import { BackupError } from '../../domain/errors.js';
import { sha256 } from '../../domain/identity.js';
import type { CapturedSource, VaultwardenSourceConfig } from '../../domain/types.js';
import { ensurePrivateDirectory, writeJsonAtomic } from '../../runtime/atomic.js';
import { captureDirectory } from './filesystem.js';

const EXCLUDED = new Set(['db.sqlite3', 'db.sqlite3-wal', 'db.sqlite3-shm', 'db.sqlite3-journal', 'icon_cache', 'tmp', 'metadata.json', 'sha256sums.txt', '.restore-marker.tmp']);

function invalid(code: string): never {
  // No SQL rows, source names, or application configuration enter diagnostics.
  throw new BackupError(code, 4, 'Vaultwarden capture failed its consistency or integrity check', 'capture');
}

function asset(root: string, parts: unknown[], size: unknown): void {
  if (!parts.every((part) => typeof part === 'string' && /^[a-zA-Z0-9_-]+$/u.test(part))) invalid('VAULTWARDEN_ASSET_REFERENCE_INVALID');
  const stat = fs.lstatSync(path.join(root, ...parts as string[]));
  if (!stat.isFile() || stat.isSymbolicLink() || !Number.isSafeInteger(Number(size)) || Number(size) < 0 || stat.size !== Number(size)) invalid('VAULTWARDEN_ASSET_INVALID');
}

export function validateVaultwarden(root: string): void {
  const db = new DatabaseSync(path.join(root, 'db.sqlite3'), { readOnly: true });
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    if (JSON.stringify(db.prepare('PRAGMA integrity_check').all()) !== '[{"integrity_check":"ok"}]') invalid('VAULTWARDEN_DATABASE_INVALID');
    if (Number(db.prepare('SELECT count(*) AS n FROM users').get()?.n) < 1) invalid('VAULTWARDEN_USERS_EMPTY');
    db.prepare('SELECT count(*) FROM ciphers').get();
    for (const row of db.prepare('SELECT id, cipher_uuid, file_size FROM attachments').all()) {
      asset(root, ['attachments', row.cipher_uuid, row.id], row.file_size);
    }
    for (const row of db.prepare('SELECT uuid, data FROM sends WHERE atype=1').all()) {
      let data: Record<string, unknown>;
      try { data = JSON.parse(String(row.data)) as Record<string, unknown>; }
      catch { invalid('VAULTWARDEN_SEND_INVALID'); }
      if (!data || typeof data !== 'object') invalid('VAULTWARDEN_SEND_INVALID');
      asset(root, ['sends', row.uuid, data.Id ?? data.id], data.Size ?? data.size);
    }
  } finally { db.close(); }
}

export async function captureVaultwarden(source: VaultwardenSourceConfig, sourceDirectory: string): Promise<CapturedSource> {
  const root = path.resolve(source.root);
  if (!fs.lstatSync(root).isDirectory() || fs.lstatSync(root).isSymbolicLink()) invalid('VAULTWARDEN_SOURCE_INVALID');
  if (!fs.lstatSync(path.join(root, 'db.sqlite3')).isFile() || fs.lstatSync(path.join(root, 'db.sqlite3')).isSymbolicLink()) invalid('VAULTWARDEN_SOURCE_INVALID');
  const db = new DatabaseSync(path.join(root, 'db.sqlite3'), { readOnly: true });
  const artifact = path.join(sourceDirectory, 'files');
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    for (let attempt = 0; attempt < 3; attempt++) {
      // Only this operation's private staging directory is retried.
      if (fs.existsSync(artifact)) fs.rmSync(artifact, { recursive: true });
      ensurePrivateDirectory(artifact);
      const version = db.prepare('PRAGMA data_version').get()?.data_version;
      const before = captureDirectory(root, null, EXCLUDED);
      const deadline = Date.now() + 60_000;
      await backup(db, path.join(artifact, 'db.sqlite3'), { rate: 64, progress: () => {
        if (Date.now() > deadline) invalid('VAULTWARDEN_CAPTURE_TIMEOUT');
      } });
      const standalone = new DatabaseSync(path.join(artifact, 'db.sqlite3'));
      try { standalone.exec('PRAGMA journal_mode=DELETE;'); } finally { standalone.close(); }
      fs.chmodSync(path.join(artifact, 'db.sqlite3'), 0o600);
      const copied = captureDirectory(root, artifact, EXCLUDED);
      const after = captureDirectory(root, null, EXCLUDED);
      if (version !== db.prepare('PRAGMA data_version').get()?.data_version || JSON.stringify(before) !== JSON.stringify(copied) || JSON.stringify(copied) !== JSON.stringify(after)) continue;
      validateVaultwarden(artifact);
      const inventory = captureDirectory(artifact, null);
      writeJsonAtomic(path.join(sourceDirectory, 'inventory.json'), { schema: 'isy.backup.filesystem-inventory/v1', entries: inventory });
      return { id: source.id, type: source.type, required: source.required, result: 'PASS', artifact,
        sha256: sha256(JSON.stringify(inventory)), bytes: inventory.reduce((sum, entry) => sum + entry.bytes, 0), entries: inventory.length };
    }
    invalid('VAULTWARDEN_SOURCE_BUSY');
  } catch (error) {
    if (error instanceof BackupError) throw error;
    invalid('VAULTWARDEN_CAPTURE_INVALID');
  } finally { db.close(); }
}
