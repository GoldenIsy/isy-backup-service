import crypto from 'node:crypto';
import type { LoadedServiceConfig } from '../domain/jobTypes.js';
import type { TargetConfig } from '../domain/types.js';
import { resolveJob } from '../config/jobs.js';
import { BackupError } from '../domain/errors.js';
import type { ArchivePin } from '../archive/capture.js';
import { ownedSnapshots,readBackupManifest,readArchivePoint,requiredArchiveRoots,assertArchiveCovers } from '../archive/recovery.js';
import { retentionCandidates,forgetSnapshots,forgetSnapshot } from '../adapters/targets/restic.js';
import { EvidenceStore,type ReceiptSummary } from '../evidence/store.js';
import { acquireLock } from '../runtime/lock.js';
import { runRetention,runForget } from './retention.js';
import { protectedPurgeSnapshots,protectedPurgeDependencies } from './purgeProtection.js';

/** Read authoritative offsite manifests. Primary archive data is never pruned. */
export async function readProtectedArchiveSnapshot(loaded:LoadedServiceConfig,target:TargetConfig) {
  if(loaded.config.schema!=='isy.backup.config/v2'||loaded.config.archive?.enabled!==true)throw new BackupError('ARCHIVE_JOB_REQUIRED',2,'enabled archive is required','retention');
  const archive=resolveJob(loaded,'revision-archive'),production=resolveJob(loaded,'production-data');
  const store=new EvidenceStore(archive.config.state_directory);
  const matchesProof=(item:ReceiptSummary,id?:string)=>
    item.operation.kind==='restore-test'&&item.operation.config_sha256===loaded.sha256
      &&item.targets.some(observed=>observed.id===target.id&&(!id||observed.snapshot_id===id));
  const proofFor=(id:string)=>{
    const latest=store.latestReceipt(item=>matchesProof(item,id));
    // A newer failed check of this exact point invalidates its older success.
    // Other snapshots retain their own independent verification outcomes.
    return latest?.result==='PASS'&&latest.targets.some(observed=>observed.id===target.id&&observed.snapshot_id===id
      &&observed.result==='PASS'&&observed.verification==='RESTORE_TEST'&&observed.verified_at)?latest:null;
  };
  const proofRequired=()=>new BackupError('ARCHIVE_RESTORE_PROOF_REQUIRED',6,'rotation requires a restore-validated archive point covering retained history','retention');
  if(!store.latestReceipt(item=>matchesProof(item)))throw proofRequired();
  const points=await ownedSnapshots(archive,target);
  const pins=new Map<string,ArchivePin>();
  const roots=new Map<string,{tenant_id:string;root:string}>();
  // A covering point preserves all previously backed-up permanent packages,
  // including history no longer referenced by a retained production snapshot.
  for(const point of points){const pin=await readArchivePoint(archive,target,point);pins.set(point.id,pin);
    for(const item of pin.packages)roots.set(item.tenant_id+'/'+item.root,{tenant_id:item.tenant_id,root:item.root});}
  for(const productionTarget of production.config.targets){
    for(const point of await ownedSnapshots(production,productionTarget)){
      const requirements=requiredArchiveRoots(await readBackupManifest(production,productionTarget,point));
      for(const item of requirements.roots)roots.set(item.tenant_id+'/'+item.root,item);
    }
  }
  const requirements={schema:'isy.archive.requirements/v1' as const,roots:[...roots.values()]};
  for(const point of points){
    try{assertArchiveCovers(pins.get(point.id)!,requirements);}
    catch(error){if(error instanceof BackupError&&error.code==='PAIR_ARCHIVE_ROOT_MISSING')continue;throw error;}
    const proof=proofFor(point.id);
    if(proof)return {snapshot:point,pin:pins.get(point.id)!,proof,
      protectedIds:new Set([point.id,...points.filter(item=>item.tags.includes('isy-backup-hold')).map(item=>item.id)])};
  }
  throw proofRequired();
}

export async function runJobRetention(loaded:LoadedServiceConfig,id:string,target:TargetConfig) {
  const job=resolveJob(loaded,id);
  if(job.jobId!=='revision-archive'||loaded.config.schema!=='isy.backup.config/v2'||loaded.config.archive?.enabled!==true)return runRetention(job,target);
  return runRetention(job,target,async()=>{
    const {protectedIds}=await readProtectedArchiveSnapshot(loaded,target);
    for(const snapshot of protectedPurgeSnapshots(job,target))protectedIds.add(snapshot);
    for(const snapshot of protectedPurgeDependencies(loaded,target))protectedIds.add(snapshot);
    const owned=new Set((await ownedSnapshots(job,target)).map(item=>item.id));
    const candidates=await retentionCandidates(target,job.config.tools??{},target.retention!);
    await forgetSnapshots(target,job.config.tools??{},candidates.filter(item=>owned.has(item)&&!protectedIds.has(item)));
  });
}

export async function runJobForget(loaded:LoadedServiceConfig,id:string,target:TargetConfig,snapshotId:string):Promise<void> {
  const job=resolveJob(loaded,id);
  if(job.jobId!=='revision-archive'||loaded.config.schema!=='isy.backup.config/v2'||loaded.config.archive?.enabled!==true){
    return runForget(job,target,snapshotId);
  }
  const release=acquireLock(job.config.state_directory,crypto.randomUUID());
  try{
    const {protectedIds}=await readProtectedArchiveSnapshot(loaded,target);
    for(const snapshot of protectedPurgeSnapshots(job,target))protectedIds.add(snapshot);
    for(const snapshot of protectedPurgeDependencies(loaded,target))protectedIds.add(snapshot);
    if(protectedIds.has(snapshotId))throw new BackupError('ARCHIVE_RECOVERY_POINT_REQUIRED',6,'the covering archive point or explicit hold cannot be deleted','retention');
    if(!(await ownedSnapshots(job,target)).some(item=>item.id===snapshotId))throw new BackupError('SNAPSHOT_ID_INVALID',2,'an exact owned archive snapshot is required','retention');
    await forgetSnapshot(target,job.config.tools??{},snapshotId);
  }finally{release();}
}
