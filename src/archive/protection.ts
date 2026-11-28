import type { LoadedServiceConfig } from '../domain/jobTypes.js';
import { canonicalJson } from '../config/load.js';
import { resolveJob } from '../config/jobs.js';
import { BackupError } from '../domain/errors.js';
import { sha256 } from '../domain/identity.js';
import { readProtectedArchiveSnapshot } from '../operations/jobRetention.js';
import { assertArchiveCovers } from './recovery.js';
import type { ArchiveStore } from './store.js';

export interface ArchiveProtectionRequest {
  schema: 'isy.archive.protection-request/v1'; target_id: string;
  packages: Array<{package_id:string;root:string}>;
}

export interface ArchiveProtection {
  schema: 'isy.archive.protection/v1'; tenant_id: string; target_id: string;
  target_type: string; config_sha256: string; snapshot_id: string; archive_root: string;
  restore_operation_id: string; verified_at: string; packages_sha256: string;
}

export function validateArchiveProtectionRequest(value: unknown): ArchiveProtectionRequest {
  const request=value as ArchiveProtectionRequest;
  if(!request || Object.keys(request).sort().join(',')!=='packages,schema,target_id'
    ||request.schema!=='isy.archive.protection-request/v1'
    ||typeof request.target_id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u.test(request.target_id)
    ||!Array.isArray(request.packages)||request.packages.length<1||request.packages.length>2048
    ||request.packages.some(item=>!item||Object.keys(item).sort().join(',')!=='package_id,root'
      ||typeof item.package_id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u.test(item.package_id)
      ||typeof item.root!=='string'||!/^[a-f0-9]{64}$/u.test(item.root))
    ||new Set(request.packages.map(item=>item.package_id)).size!==request.packages.length) {
    throw new BackupError('ARCHIVE_PROTECTION_REQUEST_INVALID',6,'exact archive roots and configured target are required','archive');
  }
  return {...request,packages:request.packages.map(item=>({...item}))
    .sort((a,b)=>a.package_id<b.package_id?-1:a.package_id>b.package_id?1:0)};
}

/** The retention owner selects and protects the same independently restored point.
 * This is current read-only evidence, not an application deletion permit. */
export async function readArchiveProtection(loaded:LoadedServiceConfig,primary:ArchiveStore,tenantId:string,input:unknown):Promise<ArchiveProtection> {
  const request=validateArchiveProtectionRequest(input);
  const archive=resolveJob(loaded,'revision-archive');
  const target=archive.config.targets.find(item=>item.id===request.target_id&&item.required);
  if(!target)throw new BackupError('ARCHIVE_PROTECTION_TARGET_REQUIRED',6,'a required configured archive target is required','archive');
  const {snapshot,pin,proof}=await readProtectedArchiveSnapshot(loaded,target);
  assertArchiveCovers(pin,{schema:'isy.archive.requirements/v1',roots:request.packages.map(item=>({tenant_id:tenantId,root:item.root}))});
  if(loaded.config.schema!=='isy.backup.config/v2'||loaded.config.archive?.enabled!==true||primary.root!==loaded.config.archive.root)
    throw new BackupError('ARCHIVE_PROTECTION_SOURCE_REQUIRED',6,'the configured permanent archive is required','archive');
  // Read the permanent store directly. Application reads may legitimately use
  // temporary recovery quarantine; it cannot stand in for this local copy.
  for(const item of request.packages){
    const stored=primary.readPackage(tenantId,item.package_id);
    if(stored.receipt.root!==item.root)throw new BackupError('ARCHIVE_INTEGRITY_FAILED',6,'required local package differs','archive');
  }
  const verified=proof.targets.find(item=>item.id===target.id&&item.snapshot_id===snapshot.id&&item.result==='PASS'
    &&item.verification==='RESTORE_TEST'&&item.verified_at)!;
  return {schema:'isy.archive.protection/v1',tenant_id:tenantId,target_id:target.id,target_type:target.type,
    config_sha256:loaded.sha256,snapshot_id:snapshot.id,archive_root:pin.root,
    restore_operation_id:proof.operation.operation_id,verified_at:verified.verified_at!,
    packages_sha256:sha256(canonicalJson(request.packages))};
}
