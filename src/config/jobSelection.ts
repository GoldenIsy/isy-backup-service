import type { BackupServiceConfig, JobId } from '../domain/jobTypes.js';
import { BackupError } from '../domain/errors.js';

export function assertJobActivation(config: BackupServiceConfig): void {
  const ids = config.jobs.map(job => job.id);
  if (new Set(ids).size !== ids.length) throw new BackupError('CONFIG_INVALID', 2, 'duplicate backup job id', 'config');
  if (config.archive?.enabled === true) {
    if (!ids.includes('production-data') || !ids.includes('revision-archive')) {
      throw new BackupError('CONFIG_INVALID', 2, 'archive requires production-data and revision-archive', 'config');
    }
  } else if (ids.includes('revision-archive')) {
    throw new BackupError('CONFIG_INVALID', 2, 'archive job requires explicit archive activation', 'config');
  }
}

export function selectJob(config: BackupServiceConfig, requested?: string): JobId {
  if (requested === undefined) {
    if (config.jobs.length !== 1) throw new BackupError('INVOCATION_INVALID', 2, 'job selection is required', 'invocation');
    return config.jobs[0]!.id;
  }
  const job = config.jobs.find(candidate => candidate.id === requested);
  if (!job) throw new BackupError('INVOCATION_INVALID', 2, 'job is not configured', 'invocation');
  return job.id;
}
