import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Readable } from 'node:stream';
import { canonicalJson } from '../config/load.js';
import { sha256 } from '../domain/identity.js';
import { BackupError } from '../domain/errors.js';
import { validatePurgeCoverage, type PurgeCoverage } from '../operations/purgeProtection.js';
import { writeJsonAtomic, ensurePrivateDirectory } from './atomic.js';

const HASH=/^[a-f0-9]{64}$/u;
function failure():never {throw new BackupError('TENANT_RECOVERY_CAPTURE_INVALID',6,'Tenant recovery inventory or captured bytes are incomplete.','capture');}
export interface RecoveryObject {
  bucket:string; object_key:string; version_id:string; is_delete_marker:boolean; is_latest:boolean;
  size:number; sha256:string|null; owner_class:string;
}
export interface TenantRecoveryInventory {
  schema:'isyreport.tenant-recovery-inventory/v1'; tenant_id:string; deletion_id:string; source_incarnation:string;
  catalog_sha256:string; object_store_sha256:string;
  datasets:Array<{dataset:string;rows:number|null;bytes:number;sha256:string|null;owner_class:string;source_installation_only?:boolean;backup_excluded?:boolean}>;
  objects:RecoveryObject[];
}
export interface RecoveryBundle { coverage:PurgeCoverage; inventory:TenantRecoveryInventory }
export interface TenantRecoveryVerification { coverage:PurgeCoverage; objects_verified:true; sql_verified:boolean }

export function validateTenantRecoveryInventory(value:unknown,coverage:PurgeCoverage,excludedTableData?:readonly string[]):TenantRecoveryInventory {
  const i=value as TenantRecoveryInventory;
  if(!i||i.schema!=='isyreport.tenant-recovery-inventory/v1'||i.tenant_id!==coverage.tenant_id
    ||i.deletion_id!==coverage.deletion_id||i.source_incarnation!==coverage.source_incarnation||!HASH.test(i.catalog_sha256)||!HASH.test(i.object_store_sha256)
    ||sha256(canonicalJson(i))!==coverage.inventory_sha256||!Array.isArray(i.datasets)||i.datasets.length>512
    ||!Array.isArray(i.objects)||i.objects.length>10000)failure();
  for(const d of i.datasets)if(!/^(?:public|app)\.[a-z_][a-z0-9_]*$/u.test(d.dataset)||typeof d.owner_class!=='string'
    ||!Number.isSafeInteger(d.bytes)||d.bytes<0
    ||(d.backup_excluded!==undefined&&d.backup_excluded!==true)
    ||(excludedTableData!==undefined&&(d.backup_excluded===true)!==excludedTableData.includes(d.dataset))
    ||(d.source_installation_only===true?d.rows!==null||d.sha256!==null||!['app.data_lifecycle_work','app.data_lifecycle_scope_boundary','app.tenant_purge_operation'].includes(d.dataset)
      :!Number.isSafeInteger(d.rows)||d.rows===null||d.rows<0||typeof d.sha256!=='string'||!HASH.test(d.sha256)))failure();
  const identities=new Set<string>();
  for(const o of i.objects){
    const identity=canonicalJson([o.bucket,o.object_key,o.version_id]);
    if(typeof o.bucket!=='string'||!o.bucket||typeof o.object_key!=='string'||!o.object_key
      ||typeof o.version_id!=='string'||!o.version_id||o.version_id.length>1024||typeof o.owner_class!=='string'
      ||typeof o.is_latest!=='boolean'||typeof o.is_delete_marker!=='boolean'||!Number.isSafeInteger(o.size)||o.size<0
      ||(o.is_delete_marker?o.sha256!==null||o.size!==0:typeof o.sha256!=='string'||!HASH.test(o.sha256))
      ||identities.has(identity))failure();
    identities.add(identity);
  }
  return i;
}

export function parseTenantRecoveryRequirements(body:Record<string,unknown>,captureId:string):RecoveryBundle[] {
  if(Object.keys(body).sort().join(',')!=='blocked,capture_id,inventories,requirements,schema'
    ||body.schema!=='isy.backup.tenant-purge-requirements/v3'||body.capture_id!==captureId
    ||!Array.isArray(body.requirements)||body.requirements.length>1024||!Array.isArray(body.inventories)
    ||body.inventories.length!==body.requirements.length||!Array.isArray(body.blocked)||body.blocked.length>1024)failure();
  const seen=new Set<string>();
  return (body.requirements as unknown[]).map((value,index)=>{
    const coverage=validatePurgeCoverage(value),inventory=validateTenantRecoveryInventory((body.inventories as unknown[])[index],coverage);
    if(seen.has(coverage.tenant_id))failure();seen.add(coverage.tenant_id);return {coverage,inventory};
  });
}

export async function captureTenantRecoveryFiles(staging:string,bundles:RecoveryBundle[],download:(tenant:string,object:RecoveryObject)=>Promise<Readable>):Promise<void> {
  let bytes=0;
  for(const {coverage,inventory} of bundles){
    const root=path.join(staging,'tenant-recovery',coverage.inventory_sha256);ensurePrivateDirectory(root);
    const objects=path.join(staging,'tenant-recovery','objects');ensurePrivateDirectory(objects);
    for(const object of inventory.objects){
      if(object.is_delete_marker)continue;
      const destination=path.join(objects,object.sha256!);
      if(fs.existsSync(destination)){if(fs.lstatSync(destination).size!==object.size||fileHash(destination)!==object.sha256)failure();continue;}
      const stream=await download(coverage.tenant_id,object),file=await fs.promises.open(destination,'wx',0o600);
      const hash=crypto.createHash('sha256');let size=0;
      try{
        for await(const chunk of stream){const data=Buffer.from(chunk);size+=data.length;bytes+=data.length;
          if(size>object.size||bytes>1073741824)failure();hash.update(data);await file.writeFile(data);}
        if(size!==object.size||hash.digest('hex')!==object.sha256)failure();await file.sync();
      }finally{stream.destroy();await file.close();}
    }
    writeJsonAtomic(path.join(root,'inventory.json'),inventory);
  }
}

function fileHash(filename:string):string {
  if(!fs.lstatSync(filename).isFile()||fs.lstatSync(filename).isSymbolicLink())failure();
  const file=fs.openSync(filename,'r'),hash=crypto.createHash('sha256'),buffer=Buffer.alloc(262144);
  try{for(;;){const size=fs.readSync(file,buffer,0,buffer.length,null);if(!size)break;hash.update(buffer.subarray(0,size));}}
  finally{fs.closeSync(file);}return hash.digest('hex');
}

// Independent restore reads only the encrypted recovery point's artifacts.
// Source storage and the application capture endpoint are never consulted.
export function verifyTenantRecoveryFiles(root:string,consistency:unknown,sources:readonly {type:string;result:string;excluded_table_data?:string[]}[]=[]):RecoveryBundle[] {
  const excludedTableData:string[]=[];
  for(const source of sources)if(source.type==='postgres'&&source.result==='PASS'&&source.excluded_table_data!==undefined){
    const names=source.excluded_table_data;
    if(!Array.isArray(names)||!names.length||names.length>64||new Set(names).size!==names.length
      ||names.some(name=>typeof name!=='string'||!/^[a-z_][a-z0-9_]{0,62}\.[a-z_][a-z0-9_]{0,62}$/u.test(name)))failure();
    excludedTableData.push(...names);
  }
  const c=consistency as {tenant_purge_requirements?:unknown;tenant_purge_recovery_schema?:unknown}|undefined;
  if(!c?.tenant_purge_requirements)return [];
  if(c.tenant_purge_recovery_schema!=='isy.backup.tenant-recovery-capture/v2'
    ||!Array.isArray(c.tenant_purge_requirements)||c.tenant_purge_requirements.length>1024)failure();
  return (c.tenant_purge_requirements as unknown[]).map(value=>{
    const coverage=validatePurgeCoverage(value),directory=path.join(root,'tenant-recovery',coverage.inventory_sha256);
    const inventory=validateTenantRecoveryInventory(JSON.parse(fs.readFileSync(path.join(directory,'inventory.json'),'utf8')),coverage,excludedTableData);
    for(const object of inventory.objects)if(!object.is_delete_marker){
      const file=path.join(root,'tenant-recovery','objects',object.sha256!);
      if(fs.lstatSync(file).size!==object.size||fileHash(file)!==object.sha256)failure();
    }
    return {coverage,inventory};
  });
}

// Hash typed row multisets after restoration has installed data and constraints.
// The verifier returns counts/hashes, never customer row bodies.
export function tenantRecoverySql(bundles:RecoveryBundle[]):{sql:string;expected:unknown[]} {
  const selections:string[]=[],tables=new Set<string>(),expected:Array<{tenant_id:string;dataset:string;rows:number;sha256:string}>=[];
  for(const {coverage,inventory} of bundles)for(const d of inventory.datasets){
    if(d.source_installation_only===true)continue;
    if(d.rows===null||d.rows>200000||!d.sha256)failure();
    const relation=d.dataset.split('.').map(p=>'"'+p+'"').join('.');
    tables.add(relation);
    const tenant="'"+coverage.tenant_id.replaceAll("'","''")+"'";
    const column=d.dataset==='public.tenant'?'id':'tenant_id';
    selections.push(`SELECT ${tenant}::text AS tenant_id,'${d.dataset}'::text AS dataset,count(*)::integer AS rows,
      encode(sha256(COALESCE(string_agg(fingerprint,''::bytea ORDER BY fingerprint),''::bytea)),'hex') AS sha256
      FROM (SELECT sha256(convert_to(to_jsonb(dataset)::text,'UTF8')) AS fingerprint
        FROM ${relation} dataset WHERE ${column}=${tenant}) source`);
    // A claimed exclusion is accepted only against the restored capture
    // manifest above. Independently prove zero restored rows, including keys.
    expected.push({tenant_id:coverage.tenant_id,dataset:d.dataset,rows:d.backup_excluded?0:d.rows,
      sha256:d.backup_excluded?sha256(Buffer.alloc(0)):d.sha256});
  }
  expected.sort((a,b)=>{const left=a.tenant_id+'\0'+a.dataset,right=b.tenant_id+'\0'+b.dataset;return left<right?-1:left>right?1:0;});
  // Only the fresh disposable verifier DB executes this script. Its ordinary
  // owner cannot bypass FORCE RLS. Temporarily disable table policies inside a
  // transaction and roll back all DDL after reading hashes; source databases,
  // original restored policy definitions and row contents remain unchanged.
  return {sql:selections.length?`BEGIN; SET LOCAL TimeZone='UTC';
    ${[...tables].map(relation=>`ALTER TABLE ${relation} DISABLE ROW LEVEL SECURITY;`).join('\n')}
    SELECT COALESCE(json_agg(checked ORDER BY tenant_id COLLATE "C",dataset COLLATE "C"),'[]'::json) FROM (${selections.join(' UNION ALL ')}) checked;
    ROLLBACK;`:"SELECT '[]'::json",
    expected};
}
