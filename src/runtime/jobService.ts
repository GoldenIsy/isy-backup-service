import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { readSecret } from '../config/load.js';
import { resolveJob } from '../config/jobs.js';
import type { LoadedServiceConfig } from '../domain/jobTypes.js';
import { BackupError } from '../domain/errors.js';
import { ControlCommandService, type LocalCommandResult } from '../control/commands.js';
import { jobsHandler } from '../control/jobsHandler.js';
import { startControlServer, type ControlServerHandle } from '../control/server.js';
import { EvidenceStore } from '../evidence/store.js';
import { checkRepository, checkRepositoryReadData } from '../adapters/targets/restic.js';
import { readJobOverview, runJobBackup } from '../operations/jobs.js';
import { runRestoreTest } from '../operations/restoreTest.js';
import { runJobRetention } from '../operations/jobRetention.js';
import { readArchiveProtection } from '../archive/protection.js';
import { reservePurgeProtection,completePurgeProtection,ensurePurgeProtection,cancelPurgeProtection } from '../operations/purgeProtection.js';
import { ensurePrivateDirectory, writeJsonAtomic } from './atomic.js';
import { acquireLock } from './lock.js';
import { terminateActiveCommands } from './process.js';
import { imageIdentity } from './version.js';
import { controlInstallationId } from './service.js';
import { ArchiveStore } from '../archive/store.js';
import { startArchiveServer } from '../archive/server.js';
import { archiveTelemetry } from '../archive/telemetry.js';
import { createArchiveRecoveryManager,type ArchiveRecoveryManager } from '../archive/recoveryManager.js';

export function jobHealthcheck(loaded: LoadedServiceConfig) {
  if (loaded.config.schema !== 'isy.backup.config/v2' || !loaded.config.service) throw new BackupError('HEALTHCHECK_FAILED', 3, 'v2 service configuration is required', 'health');
  let heartbeat: { config_sha256: string; observed_at: string; scheduler_responsive: boolean };
  try { heartbeat = JSON.parse(fs.readFileSync(path.join(loaded.config.state_directory, 'jobs-heartbeat.json'), 'utf8')); }
  catch { throw new BackupError('HEALTHCHECK_FAILED', 3, 'job coordinator heartbeat is unavailable', 'health'); }
  const age = Date.now() - Date.parse(heartbeat.observed_at);
  if (heartbeat.config_sha256 !== loaded.sha256 || !heartbeat.scheduler_responsive || !Number.isFinite(age) || age < -5000 || age > loaded.config.service.heartbeat_interval_seconds * 3000) {
    throw new BackupError('HEALTHCHECK_FAILED', 3, 'job coordinator heartbeat is stale or invalid', 'health');
  }
  return heartbeat;
}

export async function runJobService(loaded: LoadedServiceConfig): Promise<void> {
  const config = loaded.config;
  if (config.schema !== 'isy.backup.config/v2' || !config.service) throw new BackupError('CONFIG_INVALID', 2, 'serve requires a v2 service configuration', 'config');
  const service = config.service;
  ensurePrivateDirectory(config.state_directory);
  const release = acquireLock(path.join(config.state_directory, 'service'), crypto.randomUUID());
  const store = new EvidenceStore(config.state_directory);
  const runtimeId = store.runtimeIdentity().runtime_instance_id;
  let sequence = 0;
  let stopping = false;
  let operation: string | null = null;
  let control: ControlServerHandle | undefined;
  let archiveServer: ControlServerHandle | undefined;
  let maintainUploads: (() => void) | undefined;
  let nextUploadMaintenance = 0;
  let recovery: ArchiveRecoveryManager | undefined;
  let server: http.Server | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const due = new Map(config.jobs.map(job => {
    const previous = readJobOverview(loaded).jobs.find(candidate => candidate.job_id === job.id);
    return [job.id, service.run_on_start ? Date.now() : Math.max(Date.now(),
      (previous?.last_attempt_at ? Date.parse(previous.last_attempt_at) : Date.now()) + job.interval_seconds * 1000)];
  }));
  let purgeRequested=false,lastPurgeAttempt=0;
  const purgeProtection=async(clientId:string,tenantId:string,operationId:string|null,request:unknown):Promise<unknown>=>operationId===null
    ?(request as {schema?:string})?.schema==='isy.backup.purge-ensure/v1'
      ?ensurePurgeProtection(loaded,clientId,tenantId,request,()=>{purgeRequested=true;
        due.set('production-data',Math.min(due.get('production-data')??Infinity,Math.max(Date.now(),lastPurgeAttempt+60000)));})
      :reservePurgeProtection(loaded,clientId,tenantId,request)
    :(request as {schema?:string})?.schema==='isy.backup.purge-cancel/v1'
      ?cancelPurgeProtection(loaded,clientId,tenantId,operationId,request)
      :completePurgeProtection(loaded,clientId,tenantId,operationId,request);
  const allowedCommands = config.control?.enabled ? config.control.allowed_commands ?? [] : [];
  const capabilityByAction = { backup: 'backup.jobs.run.v2', 'repository-check': 'backup.jobs.check.v2',
    'read-data-check': 'backup.jobs.check.v2', 'restore-test': 'backup.jobs.restore-test.v2', cancel: 'backup.jobs.cancel.v2' };
  const capabilities = ['backup.jobs.read.v2', ...new Set(allowedCommands.map(action => capabilityByAction[action]))];
  const createObservation = () => ({ ...readJobOverview(loaded), schema: 'isy.backup.observation/v2',
    installation_id: config.control ? controlInstallationId(config.control) : null,
    runtime_instance_id: runtimeId, sequence, observed_at: new Date().toISOString(), image: imageIdentity(),
    scheduler_responsive: !stopping, current_operation_id: operation,
    next_backup_at: new Date(Math.min(...due.values())).toISOString(),
    capabilities });
  let currentObservation = createObservation();
  const observation = () => currentObservation;
  const publish = (): void => {
    sequence = store.nextObservationSequence();
    currentObservation = createObservation();
    writeJsonAtomic(path.join(config.state_directory, 'jobs-heartbeat.json'), observation());
  };
  const stop = (): void => { stopping = true; terminateActiveCommands(); publish(); };
  process.once('SIGTERM', stop); process.once('SIGINT', stop);
  try {
    if (config.archive?.enabled === true) {
      const archive = new ArchiveStore(config.archive.root);
      const onEvent=archiveTelemetry(archive,config.state_directory);
      const tenants = [...new Set(config.archive.clients.flatMap(client => client.tenants))].sort();
      let uploadTenant = 0;
      maintainUploads = () => {
        if (!tenants.length) return;
        const tenant = tenants[uploadTenant++ % tenants.length]!;
        const result = archive.collectAbandonedUploads(tenant);
        if (result.expired_uploads || result.removed_blobs) onEvent({ event_id: crypto.randomUUID(),
          observed_at: new Date().toISOString(), client_id: null, tenant_id: tenant,
          package_id: null, operation: 'upload-cleanup', result: 'PASS', code: 'ARCHIVE_UPLOAD_CLEANED' });
      };
      if(config.archive.recovery)recovery=createArchiveRecoveryManager({loaded,primary:archive,onEvent});
      archiveServer = await startArchiveServer({ archive: config.archive, store: archive, evidenceStore: store,onEvent,
        protection:(tenantId,request)=>readArchiveProtection(loaded,archive,tenantId,request),
        purgeProtection,
        ...(recovery?{recovery}:{}) });
    }else if(config.tenant_purge_api?.enabled){
      // Reuse the private application transport/audit owner. This mode has no
      // permanent archive corpus, archive job or archive read/write capability.
      const audit=new ArchiveStore(path.join(config.state_directory,'tenant-purge-api'));
      archiveServer=await startArchiveServer({archive:config.tenant_purge_api,store:audit,evidenceStore:store,
        onEvent:archiveTelemetry(audit,config.state_directory),purgeOnly:true,purgeProtection});
    }
    if (config.control?.enabled) {
      const settings = config.control;
      const installationId = () => controlInstallationId(settings);
      const commands = new ControlCommandService({
        stateDirectory: config.state_directory, installationId, configSha256: loaded.sha256,
        jobIds: config.jobs.map(job => job.id), allowedCommands,
        capabilities,
        execute: async (command, signal): Promise<LocalCommandResult> => {
          const started = new Date().toISOString();
          let operationId: string | null = null;
          let receiptCursor: string | null = null;
          const jobStore = new EvidenceStore(path.join(config.state_directory, command.job_id!));
          let result: 'SUCCEEDED' | 'FAILED' | 'CANCELLED' = 'SUCCEEDED'; let code = 'BACKUP_PASS';
          let acquired = false;
          try {
            if (command.action === 'cancel') throw new BackupError('COMMAND_INVALID', 2, 'cancel is handled by command admission', 'control');
            if (operation !== null) throw new BackupError('JOB_BUSY', 3, 'another job is executing', 'control');
            operation = command.job_id!; acquired = true;
            signal.addEventListener('abort', terminateActiveCommands, { once: true });
            publish();
            const job = resolveJob(loaded, command.job_id);
            if (command.action === 'backup') {
              const receipt = await runJobBackup(loaded, command.job_id, 'control-plane', signal);
              operationId = receipt.receipt.backup_set_id;
              receiptCursor = jobStore.operation(operationId)?.cursor ?? null;
              result = receipt.receipt.result === 'FAIL' ? 'FAILED' : 'SUCCEEDED';
              code = `BACKUP_${receipt.receipt.result}`;
            } else if (command.action === 'restore-test') {
              const receipt = await runRestoreTest(job, command.command_id, { targetId: String(command.payload.target_id), snapshotId: String(command.payload.snapshot_id) }, signal);
              operationId = receipt.operation.operation_id; receiptCursor = receipt.cursor;
              result = receipt.result === 'PASS' ? 'SUCCEEDED' : receipt.result === 'CANCELLED' ? 'CANCELLED' : 'FAILED'; code = receipt.operation.code;
            } else {
              if (command.action === 'read-data-check' && command.payload.policy !== 'full') throw new BackupError('READ_DATA_POLICY_UNSUPPORTED', 2, 'configured full-read policy is required', 'control');
              const targetId = command.payload.target_id;
              const targets = targetId === null ? job.config.targets : job.config.targets.filter(target => target.id === targetId);
              if (!targets.length) throw new BackupError('TARGET_NOT_CONFIGURED', 2, 'configured target is required', 'control');
              for (const target of targets) {
                if (signal.aborted) throw new BackupError('COMMAND_CANCELLED', 7, 'job was cancelled', 'control');
                if (command.action === 'read-data-check') await checkRepositoryReadData(target, job.config.tools);
                else await checkRepository(target, job.config.tools);
                if (signal.aborted) throw new BackupError('COMMAND_CANCELLED', 7, 'job was cancelled', 'control');
              }
              code = command.action === 'read-data-check' ? 'READ_DATA_CHECK_PASS' : 'REPOSITORY_CHECK_PASS';
              const summary = jobStore.recordCommandOperation({ operationId: command.command_id, commandId: command.command_id,
                kind: command.action, state: 'PASS', code, startedAt: started, completedAt: new Date().toISOString(),
                configSha256: loaded.sha256, image: imageIdentity(), targets: targets.map(target => ({ id: target.id,
                  provider_class: target.type === 'filesystem' ? 'filesystem' : target.type === 's3' ? 's3' : 'rclone',
                  required: target.required, result: 'PASS', snapshot_id: null,
                  verification: command.action === 'read-data-check' ? 'READ_DATA' : 'METADATA',
                  verified_at: new Date().toISOString(), code: 'TARGET_CHECK_PASS' })) });
              operationId = summary.operation.operation_id; receiptCursor = summary.cursor;
            }
          } catch (cause) {
            result = signal.aborted ? 'CANCELLED' : 'FAILED';
            code = signal.aborted ? 'COMMAND_CANCELLED' : cause instanceof BackupError ? cause.code : 'JOB_EXECUTION_FAILED';
            if (acquired && !receiptCursor && command.action !== 'cancel') {
              const summary = jobStore.recordCommandOperation({ operationId: command.command_id, commandId: command.command_id,
                kind: command.action, state: signal.aborted ? 'CANCELLED' : 'FAIL', code, startedAt: started, completedAt: new Date().toISOString(),
                configSha256: loaded.sha256, image: imageIdentity(), targets: [] });
              operationId = summary.operation.operation_id; receiptCursor = summary.cursor;
            }
          } finally {
            signal.removeEventListener('abort', terminateActiveCommands);
            if (acquired) { operation = null; publish(); }
          }
          return { schema: 'isy.backup.command-result/v1', command_id: command.command_id, idempotency_key: command.idempotency_key,
            command_digest: command.command_digest, state: result, code, operation_id: operationId, receipt_cursor: receiptCursor,
            started_at: started, completed_at: new Date().toISOString() };
        }
      });
      control = await startControlServer({ socketPath: settings.socket, ownerUid: settings.owner_uid,
        groupGid: settings.group_gid, mode: settings.mode, maximumReceiptPageSize: settings.max_receipt_page_size,
        evidenceStore: store, requestHandler: jobsHandler(loaded, observation, commands) });
    }
    server = http.createServer((request, response) => {
      if (service.status_token_file && request.headers.authorization !== `Bearer ${readSecret(service.status_token_file)}`) { response.writeHead(401); response.end(); return; }
      if (request.method !== 'GET' || !['/health/live', '/health/ready', '/status'].includes(request.url ?? '')) { response.writeHead(404); response.end(); return; }
      response.writeHead(stopping ? 503 : 200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      response.end(JSON.stringify(observation()));
    });
    await new Promise<void>((resolve, reject) => { server!.once('error', reject); server!.listen(service.port, service.listen_address, resolve); });
    publish();
    timer = setInterval(publish, service.heartbeat_interval_seconds * 1000);
    while (!stopping) {
      if (maintainUploads && Date.now() >= nextUploadMaintenance) {
        try { maintainUploads(); }
        catch (cause) { process.stderr.write(JSON.stringify({ schema: 'isy.archive.maintenance-error/v1',
          code: cause instanceof BackupError ? cause.code : 'ARCHIVE_MAINTENANCE_FAILED' }) + '\n'); }
        nextUploadMaintenance = Date.now() + 60000;
      }
      for (const job of config.jobs) {
        if (stopping || operation !== null || Date.now() < due.get(job.id)!) continue;
        operation = job.id; publish();
        const purgeRun=job.id==='production-data'&&purgeRequested;
        if(purgeRun){purgeRequested=false;lastPurgeAttempt=Date.now();}
        try {
          const backedUp = await runJobBackup(loaded, job.id, 'schedule');
          if (!stopping && backedUp.receipt.result === 'PASS' && job.restore_test?.enabled) {
            const execution = resolveJob(loaded, job.id);
            const latest = new EvidenceStore(execution.config.state_directory).latestReceipt(item =>
              item.operation.kind === 'restore-test' && item.operation.config_sha256 === loaded.sha256);
            const last = latest?.operation.completed_at ? Date.parse(latest.operation.completed_at) : 0;
            if (purgeRun || Date.now() - last >= job.restore_test.interval_seconds * 1000) {
              await runRestoreTest(execution);
            }
          }
          if(!stopping&&backedUp.receipt.result==='PASS'&&service.apply_retention){
            for(const target of job.targets)if(target.retention)await runJobRetention(loaded,job.id,target);
          }
        }
        catch (cause) {
          process.stderr.write(JSON.stringify({ schema: 'isy.backup.job-error/v2', job_id: job.id,
            code: cause instanceof BackupError ? cause.code : 'JOB_EXECUTION_FAILED' }) + '\n');
        } finally { due.set(job.id, Date.now() + job.interval_seconds * 1000); operation = null; publish(); }
      }
      if (!stopping) await new Promise(resolve => setTimeout(resolve, 100));
    }
  } finally {
    stopping = true;
    if (timer) clearInterval(timer);
    if (control) await control.close();
    if (archiveServer) await archiveServer.close();
    if (recovery) await recovery.close();
    if (server?.listening) await new Promise<void>(resolve => server!.close(() => resolve()));
    publish(); release();
    process.removeListener('SIGTERM', stop); process.removeListener('SIGINT', stop);
  }
}
