import crypto from 'node:crypto';
import path from 'node:path';
import type { LoadedServiceConfig } from '../domain/jobTypes.js';
import type { TargetConfig } from '../domain/types.js';
import { resolveJob } from '../config/jobs.js';
import { BackupError } from '../domain/errors.js';
import { ownedSnapshots,readBackupManifest,readArchivePoint,requiredArchiveRoots,assertArchiveCovers,
  archiveSourceId,restoredSnapshotRoot,verifyRestoredSourceBytes } from '../archive/recovery.js';
import { verifyArchiveCapture } from '../archive/capture.js';
import { restoreSnapshot, type RecoverySnapshot } from '../adapters/targets/restic.js';
import { validateRestoreOutput } from './restore.js';
import { writeJsonAtomic } from '../runtime/atomic.js';
import { EvidenceStore } from '../evidence/store.js';
import { imageIdentity } from '../runtime/version.js';

/** Both outputs are quarantine artifacts; this never promotes them over live data. */
export async function runPairedRestore(loaded: LoadedServiceConfig,options:{productionTarget:string;productionSnapshot:string;archiveTarget:string;output:string;archiveSnapshot?:string}) {
  if(loaded.config.schema!=='isy.backup.config/v2'||loaded.config.archive?.enabled!==true)throw new BackupError('ARCHIVE_JOB_REQUIRED',2,'paired recovery requires archive-enabled jobs','restore');
  const production=resolveJob(loaded,'production-data'),archive=resolveJob(loaded,'revision-archive');
  const target=(targets:TargetConfig[],id:string)=>{const value=targets.find(item=>item.id===id);if(!value)throw new BackupError('TARGET_NOT_CONFIGURED',2,'configured recovery targets are required','restore');return value;};
  const productionTarget=target(production.config.targets,options.productionTarget),archiveTarget=target(archive.config.targets,options.archiveTarget);
  const point=(await ownedSnapshots(production,productionTarget)).find(item=>item.id===options.productionSnapshot);
  if(!point)throw new BackupError('RESTORE_SNAPSHOT_INVALID',6,'an exact owned production snapshot is required','restore');
  const manifest=await readBackupManifest(production,productionTarget,point);const requirements=requiredArchiveRoots(manifest);
  let selected:RecoverySnapshot|undefined;
  for(const candidate of await ownedSnapshots(archive,archiveTarget)){
    if(options.archiveSnapshot&&candidate.id!==options.archiveSnapshot)continue;
    const pin=await readArchivePoint(archive,archiveTarget,candidate);
    try{assertArchiveCovers(pin,requirements);selected=candidate;break;}
    catch(error){if(!(error instanceof BackupError)||error.code!=='PAIR_ARCHIVE_ROOT_MISSING')throw error;}
  }
  if(!selected)throw new BackupError('PAIR_ARCHIVE_ROOT_MISSING',6,'no archive snapshot covers the production references','restore');
  // Validate both source/repository boundaries and the shared service state.
  const output=validateRestoreOutput({...production.config,state_directory:loaded.config.state_directory,staging_directory:loaded.config.staging_directory},options.output);
  validateRestoreOutput(archive.config,output);
  const startedAt=new Date().toISOString(),operationId=crypto.randomUUID();
  const prodOutput=path.join(output,'production-data'),archiveOutput=path.join(output,'revision-archive');
  await restoreSnapshot(productionTarget,production.config.tools??{},point.id,prodOutput);
  verifyRestoredSourceBytes(production,restoredSnapshotRoot(prodOutput,point),manifest);
  await restoreSnapshot(archiveTarget,archive.config.tools??{},selected.id,archiveOutput);
  const archiveManifest=await readBackupManifest(archive,archiveTarget,selected);
  const restored=restoredSnapshotRoot(archiveOutput,selected);verifyRestoredSourceBytes(archive,restored,archiveManifest);
  const archiveRoot=path.join(restored,'sources',archiveSourceId(archive),'files');
  assertArchiveCovers(verifyArchiveCapture(archiveRoot),requirements);
  const completedAt=new Date().toISOString();
  new EvidenceStore(archive.config.state_directory).recordCommandOperation({operationId,kind:'restore-test',commandId:null,trigger:'recovery',
    state:'PASS',code:'ARCHIVE_MATCHING_RESTORE_PASS',startedAt,completedAt,configSha256:loaded.sha256,image:imageIdentity(),
    targets:[{id:archiveTarget.id,provider_class:archiveTarget.type==='filesystem'?'filesystem':archiveTarget.type==='s3'?'s3':'rclone',required:true,result:'PASS',snapshot_id:selected.id,verification:'RESTORE_TEST',verified_at:completedAt,code:'ARCHIVE_MATCHING_RESTORE_PASS'}]});
  const receipt={schema:'isy.archive.paired-restore/v1',result:'PASS',production_snapshot:point.id,archive_snapshot:selected.id,
    required_roots:requirements.roots.length,production_directory:restoredSnapshotRoot(prodOutput,point),archive_directory:archiveRoot,completed_at:completedAt};
  writeJsonAtomic(path.join(output,'paired-restore.json'),receipt);return receipt;
}
