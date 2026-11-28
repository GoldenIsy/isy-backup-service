import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ArchiveManifest, ArchiveReceipt } from './store.js';
import { BackupError } from '../domain/errors.js';

type StoredPackage = { manifest: ArchiveManifest; receipt: ArchiveReceipt };
export type PackagePosition = { generation: number; packageId: string };

/** Disposable lookup only. Verified immutable manifests remain the authority. */
export class ArchiveMetadataIndex {
  constructor(readonly directory: string, readonly readPackage: (id: string) => StoredPackage) {}

  #stamp(): string {
    const directory = path.join(this.directory, 'packages');
    if (!fs.existsSync(directory)) return 'absent';
    const stat = fs.lstatSync(directory, { bigint: true });
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new BackupError('ARCHIVE_PATH_INVALID', 6, 'archive package directory is invalid', 'archive');
    return `${stat.dev}:${stat.ino}:${stat.mtimeNs}:${stat.ctimeNs}`;
  }

  transaction<T>(run: (database: DatabaseSync) => T, rebuild = false): T {
    const file = path.join(this.directory, 'index.sqlite');
    if (fs.existsSync(file) && (!fs.lstatSync(file).isFile() || fs.lstatSync(file).isSymbolicLink())) {
      throw new BackupError('ARCHIVE_PATH_INVALID', 6, 'archive index must be a regular file', 'archive');
    }
    const database = new DatabaseSync(file);
    fs.chmodSync(file, 0o600);
    try {
      database.exec(`PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS index_state(version INTEGER PRIMARY KEY CHECK(version=1), stamp TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS package(package_id TEXT PRIMARY KEY,entity_id TEXT NOT NULL,generation INTEGER NOT NULL,root TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS package_page ON package(generation,package_id);
        CREATE INDEX IF NOT EXISTS entity_page ON package(entity_id,generation,package_id);
        CREATE INDEX IF NOT EXISTS entity_root ON package(entity_id,root);
        CREATE TABLE IF NOT EXISTS blob_owner(package_id TEXT NOT NULL REFERENCES package(package_id) ON DELETE CASCADE,
          sha256 TEXT NOT NULL,bytes INTEGER NOT NULL,PRIMARY KEY(package_id,sha256));
        CREATE INDEX IF NOT EXISTS blob_lookup ON blob_owner(sha256);`);
      const state = database.prepare('SELECT stamp FROM index_state WHERE version=1').get();
      if (rebuild || state?.stamp !== this.#stamp()) this.#rebuild(database);
      const result = run(database);
      database.exec('COMMIT');
      return result;
    } catch (error) {
      if (database.isTransaction) database.exec('ROLLBACK');
      throw error;
    } finally { database.close(); }
  }

  #rebuild(database: DatabaseSync): void {
    const before = this.#stamp();
    database.exec('DELETE FROM blob_owner; DELETE FROM package;');
    if (before !== 'absent') {
      for (const name of fs.readdirSync(path.join(this.directory, 'packages'))) {
        if (name.endsWith('.json')) this.add(database, this.readPackage(name.slice(0, -5)));
      }
    }
    // External restore/copy tools do not share SQLite ownership. A changing
    // source cannot publish a complete index; the next read can rebuild again.
    if (before !== this.#stamp()) throw new BackupError('ARCHIVE_INDEX_SOURCE_CHANGED', 6, 'archive manifests changed during indexing', 'archive');
    this.markCurrent(database);
  }

  markCurrent(database: DatabaseSync): void {
    database.prepare('INSERT OR REPLACE INTO index_state(version,stamp) VALUES(1,?)').run(this.#stamp());
  }

  add(database: DatabaseSync, item: StoredPackage): void {
    const { manifest, receipt } = item;
    const previous = database.prepare('SELECT root FROM package WHERE package_id=?').get(manifest.package_id);
    if (previous && previous.root !== receipt.root) throw new BackupError('ARCHIVE_INTEGRITY_FAILED', 6, 'archive index identity conflicts', 'archive');
    database.prepare('INSERT OR IGNORE INTO package VALUES(?,?,?,?)').run(manifest.package_id, manifest.entity_id, manifest.generation, receipt.root);
    const insert = database.prepare('INSERT OR IGNORE INTO blob_owner VALUES(?,?,?)');
    for (const object of manifest.objects) insert.run(manifest.package_id, object.sha256, object.bytes);
  }

  page(database: DatabaseSync, { entityId, after, limit }: { entityId?: string; after: PackagePosition | null; limit: number }): string[] {
    const filters = [], values: (string | number)[] = [];
    if (entityId !== undefined) { filters.push('entity_id=?'); values.push(entityId); }
    if (after !== null) { filters.push('(generation,package_id)>(?,?)'); values.push(after.generation, after.packageId); }
    const rows = database.prepare(`SELECT package_id FROM package ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
      ORDER BY generation,package_id LIMIT ?`).all(...values, limit);
    return rows.map(row => String(row.package_id));
  }
}
