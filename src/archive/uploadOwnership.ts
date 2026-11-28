import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { BackupError } from '../domain/errors.js';

export interface UploadOwner { uploadId: string; clientId: string }
const fail = () => { throw new BackupError('ARCHIVE_UPLOAD_NOT_ACTIVE', 6, 'archive upload ownership is not active', 'archive'); };

/** Authoritative temporary ownership, separate from the rebuildable index. */
export class UploadOwnership {
  constructor(readonly directory: string) {}

  transaction<T>(run: (database: DatabaseSync) => T): T {
    const file = path.join(this.directory, 'uploads.sqlite');
    if (fs.existsSync(file) && (!fs.lstatSync(file).isFile() || fs.lstatSync(file).isSymbolicLink())) fail();
    const database = new DatabaseSync(file);
    fs.chmodSync(file, 0o600);
    try {
      database.exec(`PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS upload(upload_id TEXT PRIMARY KEY,client_id TEXT NOT NULL,expires_at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS upload_expiry ON upload(expires_at,upload_id);
        CREATE TABLE IF NOT EXISTS staged_blob(sha256 TEXT PRIMARY KEY,bytes INTEGER NOT NULL,legacy_hold INTEGER NOT NULL CHECK(legacy_hold IN (0,1)));
        CREATE TABLE IF NOT EXISTS upload_blob(upload_id TEXT REFERENCES upload(upload_id) ON DELETE CASCADE,
          sha256 TEXT REFERENCES staged_blob(sha256) ON DELETE CASCADE,PRIMARY KEY(upload_id,sha256));
        CREATE INDEX IF NOT EXISTS upload_blob_hash ON upload_blob(sha256,upload_id);`);
      const result = run(database);
      database.exec('COMMIT'); return result;
    } catch (error) { if (database.isTransaction) database.exec('ROLLBACK'); throw error; }
    finally { database.close(); }
  }

  requireActive(database: DatabaseSync, owner: UploadOwner, now: number): void {
    if (!database.prepare('SELECT 1 FROM upload WHERE upload_id=? AND client_id=? AND expires_at>?')
      .get(owner.uploadId, owner.clientId, now)) fail();
  }

  begin(database: DatabaseSync, owner: UploadOwner, now: number): number {
    const previous = database.prepare('SELECT client_id,expires_at FROM upload WHERE upload_id=?').get(owner.uploadId);
    if (previous && (previous.client_id !== owner.clientId || Number(previous.expires_at) <= now)) fail();
    const expires = now + 15 * 60 * 1000;
    database.prepare('INSERT INTO upload VALUES(?,?,?) ON CONFLICT(upload_id) DO UPDATE SET expires_at=excluded.expires_at')
      .run(owner.uploadId, owner.clientId, expires);
    return expires;
  }

  record(database: DatabaseSync, owner: UploadOwner | undefined, hash: string, bytes: number, now: number): void {
    if (owner) this.requireActive(database, owner, now);
    database.prepare(`INSERT INTO staged_blob VALUES(?,?,?) ON CONFLICT(sha256) DO UPDATE
      SET legacy_hold=max(legacy_hold,excluded.legacy_hold)`).run(hash, bytes, owner ? 0 : 1);
    if (owner) database.prepare('INSERT OR IGNORE INTO upload_blob VALUES(?,?)').run(owner.uploadId, hash);
  }
}
