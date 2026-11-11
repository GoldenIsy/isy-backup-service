import fs from 'node:fs';
import path from 'node:path';
import { resolveJob } from '../config/jobs.js';
import type { LoadedServiceConfig, JobId } from '../domain/jobTypes.js';
import type { Result } from '../domain/types.js';
import { EvidenceStore } from '../evidence/store.js';
import { BackupError } from '../domain/errors.js';
import { writeJsonAtomic } from '../runtime/atomic.js';
import { runBackup } from './backup.js';
import { createCaptureBoundary } from '../runtime/captureBoundary.js';
import { ArchiveStore } from '../archive/store.js';
import { pinArchive, materializeArchiveCapture, assertArchiveCaptureCoverage, type ArchivePin } from '../archive/capture.js';
import { ensurePrivateDirectory } from '../runtime/atomic.js';
import { readArchiveStatus, markArchiveVerified } from '../archive/telemetry.js';

export interface JobStatus {
  job_id: JobId;
  result: Result | 'NOT_RUN';
  operation_id: string | null;
  last_attempt_at: string | null;
  last_success_at: string | null;
  next_backup_at: string | null;
  interval_seconds: number;
  finding_codes: string[];
}

function requireJobs(loaded: LoadedServiceConfig) {
  if (loaded.config.schema !== 'isy.backup.config/v2') throw new BackupError('INVOCATION_INVALID', 2, 'named jobs require v2 configuration', 'invocation');
  return loaded.config;
}

function statusFile(loaded: LoadedServiceConfig, id: JobId): string {
  return path.join(loaded.config.state_directory, id, 'job-status.json');
}

function readJobStatus(loaded: LoadedServiceConfig, id: JobId): JobStatus {
  const config = requireJobs(loaded);
  const job = config.jobs.find(candidate => candidate.id === id)!;
  const empty: JobStatus = { job_id: id, result: 'NOT_RUN', operation_id: null, last_attempt_at: null,
    last_success_at: null, next_backup_at: null, interval_seconds: job.interval_seconds, finding_codes: [] };
  const file = statusFile(loaded, id);
  if (!fs.existsSync(file)) return empty;
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8')) as JobStatus & { config_sha256: string };
    if (value.config_sha256 !== loaded.sha256 || value.job_id !== id) return empty;
    return { job_id: id, result: value.result, operation_id: value.operation_id,
      last_attempt_at: value.last_attempt_at, last_success_at: value.last_success_at,
      next_backup_at: value.next_backup_at, interval_seconds: job.interval_seconds,
      finding_codes: value.finding_codes };
  } catch {
    return { ...empty, result: 'FAIL', finding_codes: ['JOB_STATE_INVALID'] };
  }
}

export function readJobOverview(loaded: LoadedServiceConfig) {
  const config = requireJobs(loaded);
  const jobs = config.jobs.map(job => {
    const status = readJobStatus(loaded, job.id);
    if (job.restore_test?.enabled) {
      const proof = new EvidenceStore(path.join(config.state_directory, job.id)).latestReceipt(item =>
        item.operation.kind === 'restore-test' && item.operation.config_sha256 === loaded.sha256);
      if (proof?.result === 'FAIL') status.finding_codes = [...new Set([...status.finding_codes, proof.operation.code])];
    }
    const retention = new EvidenceStore(path.join(config.state_directory, job.id)).latestReceipt(item =>
      item.operation.kind === 'retention' && item.operation.config_sha256 === loaded.sha256);
    if(retention?.result === 'FAIL')status.finding_codes=[...new Set([...status.finding_codes,retention.operation.code])];
    return status;
  });
  const archiveJob = jobs.find(job => job.job_id === 'revision-archive');
  const enabled = config.archive?.enabled === true;
  const recoveryFile=path.join(config.state_directory,'archive-recovery-status.json');
  const recovery=config.archive?.enabled===true&&config.archive.recovery&&fs.existsSync(recoveryFile)?JSON.parse(fs.readFileSync(recoveryFile,'utf8')):null;
  const local = enabled ? readArchiveStatus(config.state_directory) : null;
  let protection = 'NOT_ENABLED';
  if (enabled) {
    protection = archiveJob?.result === 'FAIL' ? 'FAILED' : 'OFFSITE_PENDING';
    const coverageFile = path.join(config.state_directory, 'archive-coverage.json');
    if (archiveJob?.result === 'PASS' && fs.existsSync(coverageFile) && config.archive?.enabled === true && fs.existsSync(config.archive.root)) {
      const coverage = JSON.parse(fs.readFileSync(coverageFile, 'utf8')) as { root: string; config_sha256: string };
      if (coverage.config_sha256 === loaded.sha256 && coverage.root === pinArchive(new ArchiveStore(config.archive.root)).root) protection = 'BACKED_UP';
    }
  }
  return {
    schema: 'isy.backup.jobs-status/v2' as const,
    deployment: config.deployment, environment: config.environment, config_sha256: loaded.sha256,
    state: jobs.every(job => job.result === 'PASS' && job.finding_codes.length === 0) && local?.integrity !== 'FAILED' && local?.availability !== 'UNAVAILABLE' && (!enabled || protection === 'BACKED_UP') && !recovery?.needs_primary_repair && !(recovery?.failed>0) ? 'READY' as const : 'DEGRADED' as const,
    archive: { enabled, ...local, protection,...(recovery?{recovery}:{}) },
    jobs
  };
}

export async function runJobBackup(loaded: LoadedServiceConfig, requested?: string,
  trigger: 'schedule' | 'local-manual' | 'control-plane' | 'recovery' = 'local-manual', signal?: AbortSignal) {
  requireJobs(loaded);
  const job = resolveJob(loaded, requested);
  const jobId = job.jobId!;
  const previous = readJobStatus(loaded, jobId);
  const startedAt = new Date().toISOString();
  let captureDirectory: string | undefined;
  let pin: ArchivePin | undefined;
  try {
    if (jobId === 'revision-archive' && loaded.config.schema === 'isy.backup.config/v2' && loaded.config.archive?.enabled === true) {
      const store = new ArchiveStore(loaded.config.archive.root);
      pin = pinArchive(store);
      assertArchiveCaptureCoverage(loaded.config.state_directory,pin);
      ensurePrivateDirectory(job.config.staging_directory);
      captureDirectory = fs.mkdtempSync(path.join(job.config.staging_directory, '.archive-source-'));
      const sourceRoot = path.join(captureDirectory, 'files');
      await materializeArchiveCapture(store, pin, sourceRoot);
      job.config = { ...job.config, sources: job.config.sources.map(source => source.type === 'filesystem' ? { ...source, root: sourceRoot } : source) };
    }
    const receipt = await runBackup(job, new Date(startedAt), trigger, signal,
      job.consistency ? createCaptureBoundary(job.consistency) : undefined);
    const state: JobStatus = {
      job_id: jobId, result: receipt.result, operation_id: receipt.backup_set_id,
      last_attempt_at: receipt.completed_at,
      last_success_at: receipt.result === 'PASS' ? receipt.completed_at : previous.last_success_at,
      next_backup_at: new Date(Date.parse(receipt.completed_at) + previous.interval_seconds * 1000).toISOString(),
      interval_seconds: previous.interval_seconds,
      finding_codes: [...new Set(receipt.findings.map(finding => finding.code))]
    };
    if(pin&&receipt.result==='PASS')assertArchiveCaptureCoverage(loaded.config.state_directory,pin);
    if (pin && receipt.result === 'PASS') writeJsonAtomic(path.join(loaded.config.state_directory, 'archive-coverage.json'), {
      schema: 'isy.archive.coverage/v1', config_sha256: loaded.sha256, root: pin.root, capture_id: pin.capture_id,
      backup_set_id: receipt.backup_set_id, completed_at: receipt.completed_at,packages:pin.packages,required_packages:pin.packages,
      snapshots: receipt.targets.filter(target => target.result === 'PASS').map(target => ({ target_id: target.id, snapshot_id: target.snapshot_id }))
    });
    if (pin && receipt.result === 'PASS' && loaded.config.schema === 'isy.backup.config/v2' && loaded.config.archive?.enabled === true
      && pin.root === pinArchive(new ArchiveStore(loaded.config.archive.root)).root) markArchiveVerified(loaded.config.state_directory);
    if(pin&&receipt.result==='PASS'){
      const recoveryStatus=path.join(loaded.config.state_directory,'archive-recovery-status.json');
      if(fs.existsSync(recoveryStatus))writeJsonAtomic(recoveryStatus,{...JSON.parse(fs.readFileSync(recoveryStatus,'utf8')),needs_primary_repair:false});
    }
    writeJsonAtomic(statusFile(loaded, jobId), { ...state, config_sha256: loaded.sha256 });
    return { schema: 'isy.backup.job-result/v2' as const, job_id: jobId, receipt };
  } catch (error) {
    writeJsonAtomic(statusFile(loaded, jobId), { ...previous, config_sha256: loaded.sha256, result: 'FAIL',
      last_attempt_at: startedAt, next_backup_at: new Date(Date.parse(startedAt) + previous.interval_seconds * 1000).toISOString(),
      finding_codes: [error instanceof BackupError ? error.code : 'JOB_EXECUTION_FAILED'] });
    throw error;
  } finally {
    // Only the private capture made by this invocation is temporary; permanent history is never removed.
    if (captureDirectory) fs.rmSync(captureDirectory, { recursive: true, force: false });
  }
}
