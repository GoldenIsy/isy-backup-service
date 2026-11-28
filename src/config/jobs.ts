import fs from 'node:fs';
import path from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { BackupConfig } from '../domain/types.js';
import type { BackupServiceConfig, JobId, LoadedServiceConfig, QuiescedCaptureConfig } from '../domain/jobTypes.js';
import { BackupError } from '../domain/errors.js';
import { sha256 } from '../domain/identity.js';
import { assertSeparate, canonicalJson, readConfigCandidate, readSecret, validateConfigCandidate, validateSecretFile } from './load.js';
import { assertJobActivation, selectJob } from './jobSelection.js';

const ajv = new Ajv2020({ allErrors: true, strict: true });
ajv.addSchema(JSON.parse(fs.readFileSync(new URL('../../config/backup-config.schema.json', import.meta.url), 'utf8')));
const validate = ajv.compile<BackupServiceConfig>(JSON.parse(fs.readFileSync(new URL('../../config/backup-jobs.schema.json', import.meta.url), 'utf8')));

export interface LoadedJobConfig {
  config: BackupConfig;
  sha256: string;
  jobId?: JobId;
  consistency?: QuiescedCaptureConfig;
}

export function resolveJob(loaded: LoadedServiceConfig, requested?: string): LoadedJobConfig {
  const config = loaded.config;
  if (config.schema === 'isy.backup.config/v1') {
    if (requested !== undefined) throw new BackupError('INVOCATION_INVALID', 2, 'v1 configuration has no named jobs', 'invocation');
    return { config, sha256: loaded.sha256 };
  }
  const jobId = selectJob(config, requested);
  const job = config.jobs.find(candidate => candidate.id === jobId)!;
  const { service, tools, control } = config;
  const execution: BackupConfig = {
    schema: 'isy.backup.config/v1', deployment: config.deployment, environment: config.environment,
    state_directory: path.join(config.state_directory, jobId),
    staging_directory: path.join(config.staging_directory, jobId),
    sources: job.sources, targets: job.targets,
    service: { heartbeat_interval_seconds: 30, run_on_start: false, listen_address: '127.0.0.1', port: 8080, ...service, backup_interval_seconds: job.interval_seconds },
    ...(tools ? { tools } : {}), ...(control ? { control } : {}),
    ...(job.restore_test ? { restore_test: job.restore_test } : {})
  };
  return { config: execution, sha256: loaded.sha256, jobId, ...(job.consistency ? { consistency: job.consistency } : {}) };
}

function repositoriesOverlap(first: string, second: string): boolean {
  const a = first.replace(/\/+$/u, '');
  const b = second.replace(/\/+$/u, '');
  return a === b || a.startsWith(b + '/') || b.startsWith(a + '/');
}

function validateServiceSemantics(config: BackupServiceConfig): void {
  assertJobActivation(config);
  assertSeparate(config.state_directory, config.staging_directory, 'state and staging directories');
  if(config.tenant_purge_api?.enabled){
    if(config.archive?.enabled)throw new BackupError('CONFIG_INVALID',2,'enabled archive already owns the tenant application API','config');
    const clients=new Set<string>();
    for(const client of config.tenant_purge_api.clients){
      if(clients.has(client.id))throw new BackupError('CONFIG_INVALID',2,'duplicate tenant purge client','config');
      clients.add(client.id);validateSecretFile(client.token_file,'tenant purge application token');
    }
  }
  const loaded = { config, sha256: '' };
  for (const job of config.jobs) {
    if (job.consistency) validateSecretFile(job.consistency.token_file, 'capture application token');
    if (job.consistency?.archive_references && (config.archive?.enabled !== true || job.id !== 'production-data')) {
      throw new BackupError('CONFIG_INVALID', 2, 'archive references require the enabled production-data job', 'config');
    }
    if(job.consistency?.tenant_purge_references&&job.id!=='production-data')throw new BackupError('CONFIG_INVALID',2,'tenant recovery references require production-data','config');
    validateConfigCandidate(resolveJob(loaded, job.id).config);
    for (const source of job.sources) {
      if (source.type === 'filesystem' || source.type === 'vaultwarden') {
        assertSeparate(source.root, config.state_directory, 'source and service state');
        assertSeparate(source.root, config.staging_directory, 'source and service staging');
      }
    }
  }
  if(config.archive?.enabled===true&&config.archive.recovery){
    const recovery=config.archive.recovery;
    if(!config.jobs.find(job=>job.id==='revision-archive')?.targets.some(target=>target.id===recovery.target_id))throw new BackupError('CONFIG_INVALID',2,'configured archive recovery target is required','config');
    assertSeparate(recovery.directory,config.archive.root,'recovery and primary archive');
    assertSeparate(recovery.directory,config.state_directory,'recovery and service state');
    assertSeparate(recovery.directory,config.staging_directory,'recovery and backup staging');
    for(const job of config.jobs)for(const source of job.sources)if(source.type==='filesystem'||source.type==='vaultwarden')assertSeparate(recovery.directory,source.root,'recovery and production sources');
  }
  const targets = config.jobs.flatMap(job => job.targets);
  for (let i = 0; i < targets.length; i++) {
    for (let j = i + 1; j < targets.length; j++) {
      const a = targets[i]!; const b = targets[j]!;
      if (repositoriesOverlap(a.repository, b.repository)) throw new BackupError('CONFIG_INVALID', 2, 'job repositories must not overlap', 'config');
      assertSeparate(a.cache_directory, b.cache_directory, 'job cache directories');
    }
  }
  if (config.archive?.enabled === true) {
    const archive = config.archive;
    assertSeparate(archive.root, config.state_directory, 'archive and service state');
    assertSeparate(archive.root, config.staging_directory, 'archive and service staging');
    const clients = new Set<string>();
    for (const client of archive.clients) {
      if (clients.has(client.id)) throw new BackupError('CONFIG_INVALID', 2, 'duplicate archive client', 'config');
      clients.add(client.id);
      validateSecretFile(client.token_file, 'archive client token');
    }
    const production = config.jobs.find(job => job.id === 'production-data')!;
    const history = config.jobs.find(job => job.id === 'revision-archive')!;
    if (history.sources.length !== 1 || history.sources[0]?.type !== 'filesystem' || history.sources[0].root !== archive.root || !history.sources[0].required) {
      throw new BackupError('CONFIG_INVALID', 2, 'archive job must capture the required local archive root only', 'config');
    }
    for (const source of production.sources) if (source.type === 'filesystem' || source.type === 'vaultwarden') {
      assertSeparate(source.root, archive.root, 'production source and archive');
    }
    if (!history.targets.some(target => target.required)) throw new BackupError('CONFIG_INVALID', 2, 'archive requires a mandatory protection target', 'config');
    for (const target of targets) {
      if (target.type === 'filesystem') assertSeparate(target.repository, archive.root, 'backup repository and archive');
      assertSeparate(target.cache_directory, archive.root, 'backup cache and archive');
    }
    for (const target of production.targets) for (const other of history.targets) {
      if (readSecret(target.password_file) === readSecret(other.password_file)) throw new BackupError('CONFIG_INVALID', 2, 'jobs require independent repository passwords', 'config');
    }
  }
}

export function loadServiceConfig(configPath: string): LoadedServiceConfig {
  const candidate = readConfigCandidate(configPath);
  if (candidate !== null && typeof candidate === 'object' && 'schema' in candidate && candidate.schema === 'isy.backup.config/v1') {
    return validateConfigCandidate(candidate);
  }
  if (!validate(candidate)) throw new BackupError('CONFIG_INVALID', 2, 'v2 configuration schema rejected: ' + ajv.errorsText(validate.errors), 'config');
  validateServiceSemantics(candidate);
  return { config: candidate, sha256: sha256(canonicalJson(candidate)) };
}
