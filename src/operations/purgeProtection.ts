import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { BackupError } from '../domain/errors.js';
import type { LoadedServiceConfig } from '../domain/jobTypes.js';
import type { LoadedConfig } from '../config/load.js';
import type { TargetConfig } from '../domain/types.js';
import { canonicalJson } from '../config/load.js';
import { resolveJob } from '../config/jobs.js';
import { sha256 } from '../domain/identity.js';
import { EvidenceStore } from '../evidence/store.js';
import { acquireLock } from '../runtime/lock.js';
import { writeJsonAtomic } from '../runtime/atomic.js';
import { ownedSnapshots, readBackupManifest,requiredArchiveRoots } from '../archive/recovery.js';

const HASH=/^[a-f0-9]{64}$/u;
const ID=/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;
const validId=(value:unknown):value is string=>typeof value==='string'&&ID.test(value);
const validHash=(value:unknown):value is string=>typeof value==='string'&&HASH.test(value);
export const POST_PURGE_RECOVERY_MS=30*24*60*60*1000;
export interface PurgeCoverage {
  tenant_id:string; deletion_id:string; source_incarnation:string; inventory_sha256:string;
}
export interface Protection extends PurgeCoverage {
  schema:'isy.backup.purge-protection/v1'; operation_id:string; client_id:string;
  target_id:string; target_type:string; repository_sha256:string; snapshot_id:string; config_sha256:string;
  restore_operation_id:string; verified_at:string; reserved_at:string;
  sql_verified:boolean; object_versions_verified:true;
  purge_completed_at:string|null; recoverable_until:string|null;
  dependencies:Array<{repository_sha256:string;snapshot_id:string}>;
}

// The source coordinator retries this request from its durable operation. A
// missing point wakes the existing job scheduler; it creates no second queue.
export async function ensurePurgeProtection(loaded:LoadedServiceConfig,clientId:string,tenantId:string,input:unknown,
  wake:()=>void):Promise<Protection|{schema:'isy.backup.purge-waiting/v1';reason:string}> {
  const request=input as {schema:string;operation_id:string;target_id:string;coverage:PurgeCoverage};
  if(!request||Object.keys(request).sort().join(',')!=='coverage,operation_id,schema,target_id'
    ||request.schema!=='isy.backup.purge-ensure/v1'||!validId(request.operation_id)||!validId(request.target_id)||!validId(clientId))
    fail('PURGE_PROTECTION_REQUEST_INVALID');
  const coverage=validatePurgeCoverage(request.coverage);
  if(coverage.tenant_id!==tenantId)fail('PURGE_PROTECTION_TENANT_MISMATCH');
  const job=resolveJob(loaded,'production-data'),target=job.config.targets.find(t=>t.id===request.target_id&&t.required);
  if(!target||!job.config.restore_test?.enabled||job.config.restore_test.target_id!==target.id)
    fail('PURGE_RESTORE_POLICY_REQUIRED');
  if(target.type==='filesystem')return {schema:'isy.backup.purge-waiting/v1',reason:'INDEPENDENT_BACKUP_TARGET_REQUIRED'};
  const prior=readProtections(job.config.state_directory).find(p=>p.operation_id===request.operation_id);
  if(prior){
    if(prior.client_id!==clientId||prior.target_id!==target.id||prior.repository_sha256!==sha256(target.repository)
      ||canonicalJson(coverage)!==canonicalJson(validatePurgeCoverage({tenant_id:prior.tenant_id,deletion_id:prior.deletion_id,
        source_incarnation:prior.source_incarnation,inventory_sha256:prior.inventory_sha256})))fail('PURGE_PROTECTION_CONFLICT');
    return prior;
  }
  const proof=new EvidenceStore(job.config.state_directory).latestReceipt(r=>r.operation.kind==='restore-test'
    &&r.operation.config_sha256===loaded.sha256&&r.result==='PASS'&&r.targets.some(t=>t.id===target.id&&t.result==='PASS'
      &&t.tenant_recovery?.some(v=>v.sql_verified&&v.objects_verified&&canonicalJson(v.coverage)===canonicalJson(coverage))));
  const point=proof?.targets.find(t=>t.id===target.id&&t.result==='PASS')?.snapshot_id;
  if(point){
    try{return await reservePurgeProtection(loaded,clientId,tenantId,{schema:'isy.backup.purge-protection-request/v1',
      operation_id:request.operation_id,target_id:target.id,snapshot_id:point,coverage});}
    catch(error){if(!(error instanceof BackupError)||!['LOCK_UNAVAILABLE','PURGE_SNAPSHOT_REQUIRED'].includes(error.code))throw error;}
  }
  wake();return {schema:'isy.backup.purge-waiting/v1',reason:'VERIFIED_RECOVERY_POINT_REQUIRED'};
}
function fail(code:string):never {throw new BackupError(code,6,'Tenant recovery protection is unavailable or conflicts with its durable identity.','retention');}
const file=(directory:string)=>path.join(directory,'purge-protections.json');
interface Cancellation {operation_id:string;client_id:string;coverage:PurgeCoverage}
function cancellations(directory:string):Cancellation[] {
  let value:{schema:string;cancellations:Cancellation[]};
  try{value=JSON.parse(fs.readFileSync(path.join(directory,'purge-cancellations.json'),'utf8'));}
  catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return [];return fail('PURGE_PROTECTION_STATE_INVALID');}
  if(value?.schema!=='isy.backup.purge-cancellations/v1'||!Array.isArray(value.cancellations)
    ||new Set(value.cancellations.map(p=>p.operation_id)).size!==value.cancellations.length)fail('PURGE_PROTECTION_STATE_INVALID');
  for(const p of value.cancellations){if(!validId(p.operation_id)||!validId(p.client_id))fail('PURGE_PROTECTION_STATE_INVALID');validatePurgeCoverage(p.coverage);}
  return value.cancellations;
}

export function validatePurgeCoverage(value:unknown):PurgeCoverage {
  const item=value as PurgeCoverage;
  if(!item||Object.keys(item).sort().join(',')!=='deletion_id,inventory_sha256,source_incarnation,tenant_id'
    ||!validId(item.tenant_id)||!validId(item.deletion_id)||!validId(item.source_incarnation)||!validHash(item.inventory_sha256))
    fail('PURGE_COVERAGE_INVALID');
  return {...item};
}

function readProtections(directory:string):Protection[] {
  let value:unknown;
  try{value=JSON.parse(fs.readFileSync(file(directory),'utf8'));}
  catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return [];return fail('PURGE_PROTECTION_STATE_INVALID');}
  const ledger=value as {schema:string;protections:Protection[]};
  if(ledger?.schema!=='isy.backup.purge-protections/v1'||!Array.isArray(ledger.protections)
    ||new Set(ledger.protections.map(p=>p?.operation_id)).size!==ledger.protections.length)fail('PURGE_PROTECTION_STATE_INVALID');
  for(const p of ledger.protections){
    validatePurgeCoverage({tenant_id:p.tenant_id,deletion_id:p.deletion_id,source_incarnation:p.source_incarnation,inventory_sha256:p.inventory_sha256});
    if(p.schema!=='isy.backup.purge-protection/v1'||!validId(p.operation_id)||!validId(p.client_id)
      ||!validId(p.target_id)||!['filesystem','sftp','s3','rest-server','rclone'].includes(p.target_type)||!validHash(p.repository_sha256)||!validHash(p.snapshot_id)||!validHash(p.config_sha256)
      ||!validId(p.restore_operation_id)||![p.verified_at,p.reserved_at].every(t=>typeof t==='string'&&Number.isFinite(Date.parse(t)))
      ||typeof p.sql_verified!=='boolean'||p.object_versions_verified!==true
      ||!Array.isArray(p.dependencies)||p.dependencies.some(d=>!validHash(d.repository_sha256)||!validHash(d.snapshot_id))
      ||(p.purge_completed_at===null)!==(p.recoverable_until===null)
      ||p.purge_completed_at!==null&&(!Number.isFinite(Date.parse(p.purge_completed_at))
        ||!Number.isFinite(Date.parse(p.recoverable_until!))
        ||Date.parse(p.recoverable_until!)-Date.parse(p.purge_completed_at)<POST_PURGE_RECOVERY_MS))fail('PURGE_PROTECTION_STATE_INVALID');
  }
  const cancelled=cancellations(directory);
  return ledger.protections.filter(p=>!cancelled.some(c=>c.operation_id===p.operation_id));
}

// Core must commit its native zero-effect cancellation before calling this
// port. The tombstone serializes with reserve under the same mutation lock,
// including a reservation whose response was lost before Core recorded it.
export function cancelPurgeProtection(loaded:LoadedServiceConfig,clientId:string,tenantId:string,operationId:string,input:unknown):unknown {
  const request=input as {schema:string;coverage:PurgeCoverage};
  if(!request||Object.keys(request).sort().join(',')!=='coverage,schema'||request.schema!=='isy.backup.purge-cancel/v1'
    ||!validId(clientId)||!validId(operationId))fail('PURGE_PROTECTION_REQUEST_INVALID');
  const coverage=validatePurgeCoverage(request.coverage);if(coverage.tenant_id!==tenantId)fail('PURGE_PROTECTION_TENANT_MISMATCH');
  const job=resolveJob(loaded,'production-data'),release=acquireLock(job.config.state_directory,crypto.randomUUID());
  try{
    const prior=readProtections(job.config.state_directory).find(p=>p.operation_id===operationId);
    if(prior&&(prior.client_id!==clientId||prior.tenant_id!==tenantId||prior.purge_completed_at!==null
      ||prior.inventory_sha256!==coverage.inventory_sha256||prior.deletion_id!==coverage.deletion_id||prior.source_incarnation!==coverage.source_incarnation))fail('PURGE_PROTECTION_CONFLICT');
    const values=cancellations(job.config.state_directory),item={operation_id:operationId,client_id:clientId,coverage};
    const existing=values.find(p=>p.operation_id===operationId);
    if(existing&&canonicalJson(existing)!==canonicalJson(item))fail('PURGE_PROTECTION_CONFLICT');
    if(!existing)writeJsonAtomic(path.join(job.config.state_directory,'purge-cancellations.json'),{
      schema:'isy.backup.purge-cancellations/v1',cancellations:[...values,item]});
    return {schema:'isy.backup.purge-cancelled/v1',operation_id:operationId,...coverage};
  }finally{release();}
}

export function protectedPurgeDependencies(loaded:LoadedServiceConfig,target:TargetConfig,now=new Date()):Set<string> {
  if(!Number.isFinite(now.getTime()))fail('PURGE_PROTECTION_CLOCK_INVALID');
  const job=resolveJob(loaded,'production-data'),repository=sha256(target.repository);
  return new Set(readProtections(job.config.state_directory).filter(p=>p.recoverable_until===null||Date.parse(p.recoverable_until)>now.getTime())
    .flatMap(p=>p.dependencies.filter(d=>d.repository_sha256===repository).map(d=>d.snapshot_id)));
}
function save(directory:string,protections:Protection[]):void {
  writeJsonAtomic(file(directory),{schema:'isy.backup.purge-protections/v1',protections});
}

// Call only under the existing job mutation lock. No worker lease or pause can
// expire an unfinished hold. Repository identity survives target/config renames.
export function protectedPurgeSnapshots(loaded:LoadedConfig,target:TargetConfig,now=new Date()):Set<string> {
  if(!Number.isFinite(now.getTime()))fail('PURGE_PROTECTION_CLOCK_INVALID');
  const repository=sha256(target.repository);
  return new Set(readProtections(loaded.config.state_directory).filter(p=>p.recoverable_until===null||Date.parse(p.recoverable_until)>now.getTime())
    .flatMap(p=>[{repository_sha256:p.repository_sha256,snapshot_id:p.snapshot_id},...p.dependencies])
    .filter(p=>p.repository_sha256===repository).map(p=>p.snapshot_id));
}

export async function reservePurgeProtection(loaded:LoadedServiceConfig,clientId:string,tenantId:string,input:unknown,now=new Date()):Promise<Protection> {
  const request=input as {schema:string;operation_id:string;target_id:string;snapshot_id:string;coverage:PurgeCoverage;expected_snapshot_id?:string};
  const replacing=request?.schema==='isy.backup.purge-replace/v1';
  if(!request||Object.keys(request).sort().join(',')!==(replacing?'coverage,expected_snapshot_id,operation_id,schema,snapshot_id,target_id':'coverage,operation_id,schema,snapshot_id,target_id')
    ||!['isy.backup.purge-protection-request/v1','isy.backup.purge-replace/v1'].includes(request.schema)||!validId(request.operation_id)
    ||replacing&&!validHash(request.expected_snapshot_id)
    ||!validId(clientId)||!validId(request.target_id)||!validHash(request.snapshot_id))fail('PURGE_PROTECTION_REQUEST_INVALID');
  const coverage=validatePurgeCoverage(request.coverage);
  if(!Number.isFinite(now.getTime()))fail('PURGE_PROTECTION_CLOCK_INVALID');
  if(coverage.tenant_id!==tenantId)fail('PURGE_PROTECTION_TENANT_MISMATCH');
  const job=resolveJob(loaded,'production-data');
  const target=job.config.targets.find(t=>t.id===request.target_id&&t.required);
  if(!target)fail('PURGE_PROTECTION_TARGET_REQUIRED');
  const release=acquireLock(job.config.state_directory,crypto.randomUUID());
  let releaseArchive:(()=>void)|undefined;
  try{
    if(cancellations(job.config.state_directory).some(p=>p.operation_id===request.operation_id))fail('PURGE_OPERATION_CANCELLED');
    const protections=readProtections(job.config.state_directory);
    const prior=protections.find(p=>p.operation_id===request.operation_id);
    if(prior){
      if(prior.client_id!==clientId||prior.target_id!==target.id
        ||prior.repository_sha256!==sha256(target.repository)||prior.config_sha256!==loaded.sha256
        ||canonicalJson(coverage)!==canonicalJson({tenant_id:prior.tenant_id,deletion_id:prior.deletion_id,
          source_incarnation:prior.source_incarnation,inventory_sha256:prior.inventory_sha256}))fail('PURGE_PROTECTION_CONFLICT');
      if(prior.recoverable_until!==null&&Date.parse(prior.recoverable_until)<=now.getTime())fail('PURGE_PROTECTION_EXPIRED');
      if(prior.snapshot_id===request.snapshot_id)return prior;
      if(!replacing||request.expected_snapshot_id!==prior.snapshot_id)fail('PURGE_PROTECTION_CONFLICT');
    }
    else if(replacing)fail('PURGE_PROTECTION_NOT_FOUND');
    const point=(await ownedSnapshots(job,target)).find(p=>p.id===request.snapshot_id);
    if(!point)fail('PURGE_SNAPSHOT_REQUIRED');
    const manifest=await readBackupManifest(job,target,point!);
    const consistency=manifest.consistency as {strategy?:string;state?:string;tenant_purge_requirements?:PurgeCoverage[];tenant_purge_recovery_schema?:string}|undefined;
    if(consistency?.strategy!=='quiesced'||consistency.state!=='RESUMED'
      ||consistency.tenant_purge_recovery_schema!=='isy.backup.tenant-recovery-capture/v2'
      ||!Array.isArray(consistency.tenant_purge_requirements)||consistency.tenant_purge_requirements.length>1024
      ||!consistency.tenant_purge_requirements.map(validatePurgeCoverage).some(item=>canonicalJson(item)===canonicalJson(coverage)))
      fail('PURGE_SNAPSHOT_COVERAGE_REQUIRED');
    const proof=new EvidenceStore(job.config.state_directory).latestReceipt(r=>r.operation.kind==='restore-test'
      &&r.operation.config_sha256===loaded.sha256&&r.targets.some(t=>t.id===target.id&&t.snapshot_id===point!.id));
    const verified=proof?.result==='PASS'?proof.targets.find(t=>t.id===target.id&&t.snapshot_id===point!.id
      &&t.result==='PASS'&&t.verification==='RESTORE_TEST'&&t.verified_at):null;
    if(!verified)fail('PURGE_RESTORE_PROOF_REQUIRED');
    const recovery=verified.tenant_recovery?.find(v=>v.objects_verified===true&&typeof v.sql_verified==='boolean'
      &&canonicalJson(v.coverage)===canonicalJson(coverage));
    if(!recovery)fail('PURGE_RESTORE_PROOF_REQUIRED');
    // Retain the predecessor through the same final deadline. A lost Core
    // acknowledgement can still use its old proof while the new point is held.
    const dependencies:Protection['dependencies']=prior
      ?[...prior.dependencies,{repository_sha256:prior.repository_sha256,snapshot_id:prior.snapshot_id}]:[];
    const archiveRequirements=loaded.config.schema==='isy.backup.config/v2'&&loaded.config.archive?.enabled===true
      ?requiredArchiveRoots(manifest):null;
    if(archiveRequirements?.roots.length){
      const archive=resolveJob(loaded,'revision-archive');
      const archiveTarget=archive.config.targets.find(t=>t.id===request.target_id&&t.required);
      if(!archiveTarget)fail('PURGE_ARCHIVE_PROTECTION_REQUIRED');
      releaseArchive=acquireLock(archive.config.state_directory,crypto.randomUUID());
      const protectedArchive=await (await import('./jobRetention.js')).readProtectedArchiveSnapshot(loaded,archiveTarget!);
      dependencies.push({repository_sha256:sha256(archiveTarget!.repository),snapshot_id:protectedArchive.snapshot.id});
    }
    const result:Protection={schema:'isy.backup.purge-protection/v1',operation_id:request.operation_id,client_id:clientId,
      ...coverage,target_id:target.id,target_type:target.type,repository_sha256:sha256(target.repository),snapshot_id:point!.id,config_sha256:loaded.sha256,
      restore_operation_id:proof!.operation.operation_id,verified_at:verified.verified_at!,reserved_at:prior?.reserved_at??now.toISOString(),
      sql_verified:recovery.sql_verified,object_versions_verified:true,
      purge_completed_at:prior?.purge_completed_at??null,recoverable_until:prior?.recoverable_until??null,dependencies};
    save(job.config.state_directory,[...protections.filter(p=>p.operation_id!==request.operation_id),result]);return result;
  }finally{try{releaseArchive?.();}finally{release();}}
}

export function completePurgeProtection(loaded:LoadedServiceConfig,clientId:string,tenantId:string,operationId:string,input:unknown,now=new Date()):Protection {
  const request=input as {schema:string;purge_completed_at:string};
  if(!request||Object.keys(request).sort().join(',')!=='purge_completed_at,schema'
    ||request.schema!=='isy.backup.purge-completion/v1'||!Number.isFinite(now.getTime())||!Number.isFinite(Date.parse(request.purge_completed_at))
    ||Date.parse(request.purge_completed_at)>now.getTime())fail('PURGE_COMPLETION_INVALID');
  const job=resolveJob(loaded,'production-data'),release=acquireLock(job.config.state_directory,crypto.randomUUID());
  try{
    const protections=readProtections(job.config.state_directory),item=protections.find(p=>p.operation_id===operationId
      &&p.tenant_id===tenantId&&p.client_id===clientId);
    if(!item)fail('PURGE_PROTECTION_NOT_FOUND');
    if(Date.parse(request.purge_completed_at)<Date.parse(item!.reserved_at))fail('PURGE_COMPLETION_INVALID');
    if(item!.purge_completed_at!==null){
      if(item!.purge_completed_at!==request.purge_completed_at)fail('PURGE_COMPLETION_CONFLICT');
      return item!;
    }
    item!.purge_completed_at=request.purge_completed_at;
    item!.recoverable_until=new Date(Math.max(now.getTime(),Date.parse(request.purge_completed_at))+POST_PURGE_RECOVERY_MS).toISOString();
    save(job.config.state_directory,protections);return item!;
  }finally{release();}
}
