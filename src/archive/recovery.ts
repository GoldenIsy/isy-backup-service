import fs from 'node:fs';
import path from 'node:path';
import { recoverySnapshots, snapshotJson, type RecoverySnapshot } from '../adapters/targets/restic.js';
import { canonicalJson } from '../config/load.js';
import { BackupError } from '../domain/errors.js';
import { sha256 } from '../domain/identity.js';
import type { CapturedSource, TargetConfig } from '../domain/types.js';
import {verifyTenantRecoveryFiles} from '../runtime/tenantRecoveryCapture.js';
import type { LoadedJobConfig } from '../config/jobs.js';
import type { ArchiveRequirements } from '../runtime/captureBoundary.js';
import type { ArchivePin } from './capture.js';
import { captureDirectory } from '../adapters/sources/filesystem.js';
import { validateVaultwarden } from '../adapters/sources/vaultwarden.js';

function invalid(code: string): never { throw new BackupError(code,6,'Recovery metadata or required archive coverage is unavailable.','restore'); }
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;
const HASH = /^[a-f0-9]{64}$/u;

export interface BackupManifest {
  schema: 'isy.backup.manifest/v1'; deployment: string; backup_set_id: string;
  sources: CapturedSource[];
  consistency?: { archive_requirements?: ArchiveRequirements };
}

export function validateArchivePin(value: unknown): ArchivePin {
  const pin=value as ArchivePin;
  if(!pin||pin.schema!=='isy.archive.capture/v1'||!Array.isArray(pin.packages)
    ||pin.packages.some(item=>!item||!ID.test(item.tenant_id)||!ID.test(item.package_id)||!HASH.test(item.root))
    ||pin.root!==sha256(canonicalJson(pin.packages)))invalid('ARCHIVE_CAPTURE_INVALID');
  return pin;
}

export function requiredArchiveRoots(manifest: BackupManifest): ArchiveRequirements {
  const required=manifest.consistency?.archive_requirements;
  if(!required||required.schema!=='isy.archive.requirements/v1'||!Array.isArray(required.roots)
    ||required.roots.some(item=>!item||!ID.test(item.tenant_id)||!HASH.test(item.root)))invalid('PAIR_REQUIREMENTS_MISSING');
  return required;
}

export function assertArchiveCovers(pin: ArchivePin, requirements: ArchiveRequirements): void {
  const roots=new Set(pin.packages.map(item=>item.tenant_id+'/'+item.root));
  if(requirements.roots.some(item=>!roots.has(item.tenant_id+'/'+item.root)))invalid('PAIR_ARCHIVE_ROOT_MISSING');
}

export async function ownedSnapshots(job: LoadedJobConfig, target: TargetConfig): Promise<RecoverySnapshot[]> {
  return (await recoverySnapshots(target,job.config.tools)).filter(item=>item.hostname===job.config.deployment
    && item.tags.some(tag=>tag.startsWith('isy-backup-set:')));
}

export async function readBackupManifest(job: LoadedJobConfig, target: TargetConfig, point: RecoverySnapshot): Promise<BackupManifest> {
  const manifest=await snapshotJson(target,job.config.tools??{},point,'manifest.json') as BackupManifest;
  if(manifest.schema!=='isy.backup.manifest/v1'||manifest.deployment!==job.config.deployment
    ||!point.tags.includes('isy-backup-set:'+manifest.backup_set_id)||!Array.isArray(manifest.sources))invalid('RECOVERY_MANIFEST_INVALID');
  for(const source of job.config.sources.filter(item=>item.required)){
    if(!manifest.sources.some(item=>item.id===source.id&&item.type===source.type&&item.required&&item.result==='PASS'))invalid('RECOVERY_SOURCE_MISSING');
  }
  return manifest;
}

export function archiveSourceId(job: LoadedJobConfig): string {
  if(job.jobId!=='revision-archive'||job.config.sources.length!==1||job.config.sources[0]!.type!=='filesystem')invalid('ARCHIVE_JOB_REQUIRED');
  return job.config.sources[0]!.id;
}

export async function readArchivePoint(job: LoadedJobConfig,target: TargetConfig,point: RecoverySnapshot): Promise<ArchivePin> {
  await readBackupManifest(job,target,point);
  return validateArchivePin(await snapshotJson(target,job.config.tools??{},point,'sources/'+archiveSourceId(job)+'/files/archive-capture.json'));
}

export function restoredSnapshotRoot(output: string, point: RecoverySnapshot): string {
  const root=path.resolve(output,'.'+point.paths[0]!);
  const relative=path.relative(output,root);
  if(relative.startsWith('..')||path.isAbsolute(relative))invalid('RECOVERY_PATH_INVALID');
  return root;
}

/** Verify captured bytes without applying SQL to a running database. */
export function verifyRestoredSourceBytes(job: LoadedJobConfig,root: string,manifest: BackupManifest): void {
  verifyTenantRecoveryFiles(root,manifest.consistency);
  for(const source of job.config.sources){
    const observed=manifest.sources.find(item=>item.id===source.id&&item.type===source.type&&item.result==='PASS');
    if(!observed){if(source.required)invalid('RECOVERY_SOURCE_MISSING');continue;}
    const directory=path.join(root,'sources',source.id);
    if(source.type==='postgres'){
      if(sha256(fs.readFileSync(path.join(directory,'database.dump')))!==observed.sha256)invalid('RESTORE_TEST_POSTGRES_HASH_FAILED');
    }else{
      const artifact=path.join(directory,source.type==='s3'?'objects':'files');
      const actual=captureDirectory(artifact,null);
      const inventory=JSON.parse(fs.readFileSync(path.join(directory,'inventory.json'),'utf8')) as {entries:unknown};
      if(canonicalJson(actual)!==canonicalJson(inventory.entries)||sha256(JSON.stringify(actual))!==observed.sha256)invalid('RESTORE_TEST_INVENTORY_FAILED');
      if(source.type==='vaultwarden')validateVaultwarden(artifact);
    }
  }
}
