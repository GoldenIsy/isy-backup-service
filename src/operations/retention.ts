import crypto from 'node:crypto';
import path from 'node:path';
import { applyRetention,retentionCandidates,forgetSnapshots,forgetSnapshot } from '../adapters/targets/restic.js';
import { protectedPurgeSnapshots } from './purgeProtection.js';
import type { LoadedConfig } from '../config/load.js';
import { BackupError } from '../domain/errors.js';
import type { RetentionReceipt, TargetConfig } from '../domain/types.js';
import { EvidenceStore } from '../evidence/store.js';
import { writeJsonAtomic } from '../runtime/atomic.js';
import { acquireLock } from '../runtime/lock.js';
import { imageIdentity } from '../runtime/version.js';

export async function runRetention(loaded: LoadedConfig, target: TargetConfig, guardedOperation?: () => Promise<void>): Promise<RetentionReceipt> {
  if (!target.retention) {
    throw new BackupError('RETENTION_POLICY_REQUIRED', 2, `target ${target.id} has no retention policy`, 'invocation');
  }
  const operationId = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  const release = acquireLock(loaded.config.state_directory, operationId);
  let result: RetentionReceipt['result'] = 'PASS';
  let code = 'RETENTION_PASS';
  try {
    if (guardedOperation) await guardedOperation();
    else {
      const protectedIds=protectedPurgeSnapshots(loaded,target);
      if(!protectedIds.size)await applyRetention(target,loaded.config.tools??{},target.retention);
      else await forgetSnapshots(target,loaded.config.tools??{},(await retentionCandidates(target,loaded.config.tools??{},target.retention))
        .filter(id=>!protectedIds.has(id)));
    }
  } catch (error) {
    result = 'FAIL';
    code = error instanceof BackupError ? error.code : 'RETENTION_FAILED';
  } finally {
    release();
  }
  const completedAt = new Date().toISOString();
  const receipt: RetentionReceipt = {
    schema: 'isy.backup.retention-receipt/v1',
    operation: 'retention',
    operation_id: operationId,
    deployment: loaded.config.deployment,
    environment: loaded.config.environment,
    target: target.id,
    result,
    code,
    started_at: startedAt,
    completed_at: completedAt,
    config_sha256: loaded.sha256,
    image: imageIdentity(),
    policy: target.retention
  };
  writeJsonAtomic(path.join(loaded.config.state_directory, 'retention', `${operationId}.json`), receipt);
  new EvidenceStore(loaded.config.state_directory).recordCommandOperation({
    operationId,
    kind: 'retention',
    commandId: null,
    trigger: 'local-manual',
    state: result,
    code,
    startedAt,
    completedAt,
    configSha256: loaded.sha256,
    image: imageIdentity(),
    targets: [{
      id: target.id,
      provider_class: target.type === 'filesystem' ? 'filesystem' : target.type === 's3' ? 's3' : 'rclone',
      required: target.required,
      result,
      snapshot_id: null,
      verification: 'NONE',
      verified_at: result === 'PASS' ? completedAt : null,
      code
    }]
  });
  return receipt;
}

export async function runForget(loaded:LoadedConfig,target:TargetConfig,snapshotId:string):Promise<void> {
  const release=acquireLock(loaded.config.state_directory,crypto.randomUUID());
  try{
    if(!/^[a-f0-9]{8,64}$/u.test(snapshotId))throw new BackupError('SNAPSHOT_ID_INVALID',2,'an immutable snapshot identity is required','retention');
    if([...protectedPurgeSnapshots(loaded,target)].some(id=>id.startsWith(snapshotId)))throw new BackupError('PURGE_RECOVERY_POINT_REQUIRED',6,'unfinished purge or post-purge recovery requires this snapshot','retention');
    await forgetSnapshot(target,loaded.config.tools??{},snapshotId);
  }finally{release();}
}
