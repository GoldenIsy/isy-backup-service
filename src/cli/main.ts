#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { checkRepository, forgetSnapshot, initializeRepository, listSnapshots } from '../adapters/targets/restic.js';
import { loadConfig } from '../config/load.js';
import { loadServiceConfig, resolveJob } from '../config/jobs.js';
import { BackupError, errorMessage } from '../domain/errors.js';
import { exportDeployment } from '../deployment/export.js';
import { runBackup } from '../operations/backup.js';
import { readJobOverview, runJobBackup } from '../operations/jobs.js';
import { doctor } from '../operations/doctor.js';
import { runRestore } from '../operations/restore.js';
import { runPairedRestore } from '../operations/pairedRestore.js';
import { runRestoreTest } from '../operations/restoreTest.js';
import { runRetention } from '../operations/retention.js';
import { runJobRetention,runJobForget } from '../operations/jobRetention.js';
import { imageIdentity } from '../runtime/version.js';
import { healthcheck, runService } from '../runtime/service.js';
import { jobHealthcheck, runJobService } from '../runtime/jobService.js';

function option(name: string, required = true): string | undefined {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  if (required && (!value || value.startsWith('--'))) throw new BackupError('INVOCATION_INVALID', 2, `${name} is required`, 'invocation');
  return value;
}

function configPath(): string {
  return path.resolve(option('--config') ?? '');
}

function targetById(config: ReturnType<typeof loadConfig>['config'], id: string | undefined) {
  const target = config.targets.find((candidate) => candidate.id === id);
  if (!target) throw new BackupError('INVOCATION_INVALID', 2, 'configured --target is required', 'invocation');
  return target;
}

function emit(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

async function main(): Promise<number> {
  const [command, subcommand] = process.argv.slice(2);
  if (command === 'version') {
    emit({ schema: 'isy.backup.version/v1', ...imageIdentity(), node: process.version });
    return 0;
  }
  if (command === 'deployment' && subcommand === 'export') {
    const output = path.resolve(option('--output') ?? '');
    const files = exportDeployment(output,{archive:process.argv.includes('--archive')});
    emit({ schema: 'isy.backup.deployment-export/v1', result: 'PASS', output, files });
    return 0;
  }
  if (command === 'config' && subcommand === 'validate') {
    const loaded = loadServiceConfig(configPath());
    emit({ schema: 'isy.backup.config-validation/v1', result: 'PASS', config_sha256: loaded.sha256 });
    return 0;
  }
  const serviceLoaded = loadServiceConfig(configPath());
  if (serviceLoaded.config.schema === 'isy.backup.config/v2' && command === 'serve') {
    await runJobService(serviceLoaded); return 0;
  }
  if (serviceLoaded.config.schema === 'isy.backup.config/v2' && command === 'backup') {
    const result = await runJobBackup(serviceLoaded, option('--job', false));
    emit(result);
    return result.receipt.result === 'FAIL' ? 5 : 0;
  }
  if (serviceLoaded.config.schema === 'isy.backup.config/v2' && command === 'status' && !option('--job', false)) {
    emit(process.argv.includes('--healthcheck') ? jobHealthcheck(serviceLoaded) : readJobOverview(serviceLoaded));
    return 0;
  }
  if (command === 'restore-pair') {
    emit(await runPairedRestore(serviceLoaded,{productionTarget:option('--target')!,productionSnapshot:option('--snapshot')!,
      archiveTarget:option('--archive-target')!,output:option('--output')!,...(option('--archive-snapshot',false)?{archiveSnapshot:option('--archive-snapshot',false)!}:{})}));
    return 0;
  }
  const loaded = resolveJob(serviceLoaded, option('--job', false));
  if (command === 'serve') {
    await runService(loaded);
    return 0;
  }
  if (command === 'doctor') {
    const result = await doctor(loaded.config);
    emit({ schema: 'isy.backup.doctor/v1', ...result });
    return result.result === 'PASS' ? 0 : 3;
  }
  if (command === 'backup') {
    const receipt = await runBackup(loaded);
    emit(receipt);
    if (receipt.result === 'PASS' || receipt.result === 'WARN') return 0;
    return receipt.sources.some((source) => source.required && source.result === 'FAIL') ? 4 : 5;
  }
  if (command === 'repository' && subcommand === 'init') {
    const target = targetById(loaded.config, option('--target'));
    await initializeRepository(target, loaded.config.tools);
    emit({ schema: 'isy.backup.repository-operation/v1', operation: 'init', target: target.id, result: 'PASS' });
    return 0;
  }
  if (command === 'check') {
    const target = targetById(loaded.config, option('--target'));
    await checkRepository(target, loaded.config.tools);
    emit({ schema: 'isy.backup.repository-operation/v1', operation: 'check', target: target.id, result: 'PASS' });
    return 0;
  }
  if (command === 'snapshots') {
    const target = targetById(loaded.config, option('--target'));
    emit({ schema: 'isy.backup.snapshots/v1', target: target.id, snapshots: await listSnapshots(target, loaded.config.tools) });
    return 0;
  }
  if (command === 'restore') {
    const target = targetById(loaded.config, option('--target'));
    await runRestore(loaded.config, target, option('--snapshot') ?? '', option('--output') ?? '');
    emit({ schema: 'isy.backup.restore/v1', target: target.id, snapshot: option('--snapshot'), output: option('--output'), result: 'PASS' });
    return 0;
  }
  if (command === 'restore-test') {
    const result = await runRestoreTest(loaded);
    emit(result);
    return result.result === 'PASS' ? 0 : 6;
  }
  if (command === 'forget') {
    const target = targetById(loaded.config, option('--target'));
    const snapshot = option('--snapshot') ?? '';
    if (option('--confirm-delete') !== snapshot) {
      throw new BackupError('DELETE_CONFIRMATION_REQUIRED', 2, '--confirm-delete must exactly match --snapshot', 'invocation');
    }
    if(serviceLoaded.config.schema==='isy.backup.config/v2')await runJobForget(serviceLoaded,loaded.jobId!,target,snapshot);
    else await forgetSnapshot(target, loaded.config.tools ?? {}, snapshot);
    emit({ schema: 'isy.backup.repository-operation/v1', operation: 'forget-prune', target: target.id, snapshot, result: 'PASS' });
    return 0;
  }
  if (command === 'retention') {
    const target = targetById(loaded.config, option('--target'));
    const receipt = serviceLoaded.config.schema==='isy.backup.config/v2'
      ? await runJobRetention(serviceLoaded,loaded.jobId!,target) : await runRetention(loaded, target);
    emit(receipt);
    return receipt.result === 'PASS' ? 0 : 6;
  }
  if (command === 'status') {
    if (process.argv.includes('--healthcheck')) {
      emit(healthcheck(loaded));
      return 0;
    }
    const statusFile = path.join(loaded.config.state_directory, 'status.json');
    if (!fs.existsSync(statusFile)) throw new BackupError('STATUS_UNAVAILABLE', 3, 'no completed backup status exists', 'status');
    emit(JSON.parse(fs.readFileSync(statusFile, 'utf8')));
    return 0;
  }
  throw new BackupError('INVOCATION_INVALID', 2, 'unknown command', 'invocation');
}

main().then((code) => { process.exitCode = code; }).catch((error: unknown) => {
  const code = error instanceof BackupError ? error.exitCode : 1;
  emit({ schema: 'isy.backup.error/v1', result: 'FAIL', code: error instanceof BackupError ? error.code : 'INTERNAL_ERROR', detail: errorMessage(error).slice(0, 4096) });
  process.exitCode = code;
});
