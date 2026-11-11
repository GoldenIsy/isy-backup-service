import fs from 'node:fs';
import path from 'node:path';
import type { ArchiveApiEvent } from './server.js';
import type { ArchiveStore } from './store.js';
import { writeJsonAtomic } from '../runtime/atomic.js';

export interface ArchiveStatus {
  availability: 'AVAILABLE' | 'UNAVAILABLE'; integrity: 'UNKNOWN' | 'FAILED' | 'VERIFIED';
  package_count: number; tenant_count: number; bytes: number;
  last_commit_at: string | null; last_event_at: string | null; error_count: number;
  last_error: { code: string; correlation_id: string; occurred_at: string; phase: 'archive'; owner: 'backup_service' } | null;
}

export function readArchiveStatus(stateDirectory: string): ArchiveStatus | null {
  const file = path.join(stateDirectory, 'archive-status.json');
  if (!fs.existsSync(file)) return null;
  const item = JSON.parse(fs.readFileSync(file, 'utf8')) as ArchiveStatus;
  // Only operational counters/typed diagnostics leave this local state boundary.
  return { availability: item.availability, integrity: item.integrity, package_count: item.package_count,
    tenant_count: item.tenant_count, bytes: item.bytes, last_commit_at: item.last_commit_at,
    last_event_at: item.last_event_at, error_count: item.error_count,
    last_error: item.last_error ? { code: item.last_error.code, correlation_id: item.last_error.correlation_id,
      occurred_at: item.last_error.occurred_at, phase: 'archive', owner: 'backup_service' } : null };
}

export function archiveTelemetry(store: ArchiveStore, stateDirectory: string): (event: ArchiveApiEvent) => void {
  let status: ArchiveStatus = readArchiveStatus(stateDirectory) ?? { availability: 'AVAILABLE', integrity: 'UNKNOWN',
    package_count: 0, tenant_count: 0, bytes: 0, last_commit_at: null, last_event_at: null, error_count: 0, last_error: null };
  status = { ...status, ...store.summary(), availability: 'AVAILABLE' };
  writeJsonAtomic(path.join(stateDirectory, 'archive-status.json'), status);
  return event => {
    status = readArchiveStatus(stateDirectory) ?? status;
    store.recordAudit(event);
    const failed = event.result === 'FAIL';
    status = { ...status, last_event_at: event.observed_at,
      ...(event.result === 'PASS' ? { availability: 'AVAILABLE' as const } : {}),
      error_count: status.error_count + (failed ? 1 : 0),
      ...(event.code === 'ARCHIVE_COMMIT_PASS' ? { ...store.summary(), last_commit_at: event.observed_at } : {}),
      ...(event.code === 'ARCHIVE_INTEGRITY_FAILED' ? { integrity: 'FAILED' as const } : {}),
      ...(event.code === 'ARCHIVE_OPERATION_FAILED' ? { availability: 'UNAVAILABLE' as const } : {}),
      ...(failed ? { last_error: { code: event.code, correlation_id: event.event_id, occurred_at: event.observed_at,
        phase: 'archive' as const, owner: 'backup_service' as const } } : {}) };
    writeJsonAtomic(path.join(stateDirectory, 'archive-status.json'), status);
    // Deliberately omit tenant/entity/package IDs, tokens and customer content.
    writeJsonAtomic(path.join(stateDirectory, 'archive-events', event.event_id + '.json'), {
      schema: 'isy.archive.operation-event/v1', event_id: event.event_id, observed_at: event.observed_at,
      operation: event.operation, result: event.result, code: event.code, correlation_id: event.event_id,
      phase: 'archive', owner: 'backup_service'
    });
  };
}


/** A full verified local capture is distinct from offsite protection. */
export function markArchiveVerified(stateDirectory: string): void {
  const status = readArchiveStatus(stateDirectory);
  if (status) writeJsonAtomic(path.join(stateDirectory, 'archive-status.json'), { ...status, integrity: 'VERIFIED' });
}
