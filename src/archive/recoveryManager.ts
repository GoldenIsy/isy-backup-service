import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { LoadedServiceConfig } from '../domain/jobTypes.js';
import { resolveJob } from '../config/jobs.js';
import { BackupError } from '../domain/errors.js';
import { ensurePrivateDirectory,writeJsonAtomic } from '../runtime/atomic.js';
import { restoreSnapshot } from '../adapters/targets/restic.js';
import { ownedSnapshots,readArchivePoint,archiveSourceId,restoredSnapshotRoot } from './recovery.js';
import { requireArchivePackages } from './capture.js';
import { ArchiveStore,archiveId } from './store.js';
import type { ArchiveApiEvent } from './server.js';

export interface RecoverySelector { package_id?:string; blob_sha256?:string; entity_id?:string }
type State='QUEUED'|'RUNNING'|'READY'|'FAILED'|'EXPIRED';
interface RequestRecord {
  schema:'isy.archive.recovery/v1';request_id:string;client_id:string;tenant_id:string;selector:RecoverySelector;
  state:State;code:string;created_at:string;completed_at:string|null;expires_at:string|null;
  archive_relative?:string;snapshot_id?:string;
}
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
function failure(code:string):never {throw new BackupError(code,6,'Archive recovery is unavailable.','archive');}

/** One bounded private tenant restore queue; no promotion into the primary store. */
export function createArchiveRecoveryManager(options:{loaded:LoadedServiceConfig;primary:ArchiveStore;
  onEvent:(event:ArchiveApiEvent)=>void;clock?:()=>Date}) {
  const {loaded,primary}=options;
  if(loaded.config.schema!=='isy.backup.config/v2'||loaded.config.archive?.enabled!==true||!loaded.config.archive.recovery)throw new BackupError('ARCHIVE_RECOVERY_DISABLED',2,'archive recovery is not configured','archive');
  const config=loaded.config.archive.recovery,job=resolveJob(loaded,'revision-archive');
  const target=job.config.targets.find(item=>item.id===config.target_id)!;
  const clock=options.clock??(()=>new Date());const requests=new Map<string,RequestRecord>();
  let stopping=false;let running:Promise<void>|null=null;let lastStatus='';
  ensurePrivateDirectory(config.directory);
  const directory=(id:string)=>path.join(config.directory,id);
  const persist=(item:RequestRecord)=>writeJsonAtomic(path.join(directory(item.request_id),'request.json'),item);
  for(const name of fs.readdirSync(config.directory))if(UUID.test(name)){
    const item=JSON.parse(fs.readFileSync(path.join(directory(name),'request.json'),'utf8')) as RequestRecord;
    if(item.schema!=='isy.archive.recovery/v1'||item.request_id!==name)failure('ARCHIVE_RECOVERY_STATE_INVALID');
    if(item.state==='RUNNING')item.state='QUEUED';requests.set(name,item);
  }
  const status=(item:RequestRecord)=>({schema:item.schema,request_id:item.request_id,state:item.state,code:item.code,
    created_at:item.created_at,completed_at:item.completed_at,expires_at:item.expires_at});
  const publish=()=>{
    const values=[...requests.values()];const statusFile=path.join(loaded.config.state_directory,'archive-recovery-status.json');
    const previous=fs.existsSync(statusFile)?JSON.parse(fs.readFileSync(statusFile,'utf8')):{};
    const aggregate={enabled:true,needs_primary_repair:previous.needs_primary_repair===true,
      queued:values.filter(item=>item.state==='QUEUED').length,running:values.filter(item=>item.state==='RUNNING').length,
      ready:values.filter(item=>item.state==='READY').length,failed:values.filter(item=>item.state==='FAILED').length,
      expired:values.filter(item=>item.state==='EXPIRED').length,
      last_success_at:values.filter(item=>item.state==='READY').map(item=>item.completed_at!).sort().at(-1)??null,
      last_error:values.filter(item=>item.state==='FAILED').sort((a,b)=>b.completed_at!.localeCompare(a.completed_at!))[0]?.code??null};
    const text=JSON.stringify(aggregate);if(text!==lastStatus){writeJsonAtomic(path.join(loaded.config.state_directory,'archive-recovery-status.json'),aggregate);lastStatus=text;}
  };
  const event=(item:RequestRecord)=>options.onEvent({event_id:crypto.randomUUID(),observed_at:clock().toISOString(),
    client_id:item.client_id,tenant_id:item.tenant_id,recovery_id:item.request_id,operation:'recovery',result:item.state==='FAILED'?'FAIL':'PASS',
    code:item.code,package_id:item.selector.package_id??null});
  const get=(tenant:string,client:string,id:string)=>{
    const item=requests.get(id);
    if(!item||item.tenant_id!==tenant||item.client_id!==client)failure('ARCHIVE_RECOVERY_NOT_FOUND');
    return item!;
  };
  const storeFor=(item:RequestRecord)=>{
    if(item.state!=='READY'||!item.archive_relative)failure(item.state==='EXPIRED'?'ARCHIVE_RECOVERY_EXPIRED':'ARCHIVE_RECOVERY_NOT_READY');
    const root=path.resolve(directory(item.request_id),item.archive_relative!);
    if(!root.startsWith(directory(item.request_id)+path.sep))failure('ARCHIVE_RECOVERY_STATE_INVALID');
    return new ArchiveStore(root);
  };
  const fulfills=(store:ArchiveStore,tenant:string,selector:RecoverySelector)=>{
    try{
      if(selector.package_id)return Boolean(store.readPackage(tenant,selector.package_id));
      const packages=store.listPackages(tenant,selector.entity_id);
      if(selector.blob_sha256)return packages.some(item=>item.manifest.objects.some(blob=>blob.sha256===selector.blob_sha256))&&Boolean(store.readBlob(tenant,selector.blob_sha256));
      return packages.length>0;
    }catch{return false;}
  };
  const sweep=()=>{
    const now=clock().getTime();
    for(const item of requests.values()){
      if(item.expires_at&&Date.parse(item.expires_at)<=now&&['READY','FAILED'].includes(item.state)){
        const data=path.join(directory(item.request_id),'data');if(fs.existsSync(data))fs.rmSync(data,{recursive:true});
        item.state='EXPIRED';item.code='ARCHIVE_RECOVERY_EXPIRED';delete item.archive_relative;persist(item);event(item);
      }
      if(item.state==='EXPIRED'&&now-Date.parse(item.expires_at!)>=86400000){
        fs.rmSync(directory(item.request_id),{recursive:true});requests.delete(item.request_id);
      }
    }publish();
  };
  const work=async(item:RequestRecord)=>{
    item.state='RUNNING';item.code='ARCHIVE_RECOVERY_RUNNING';persist(item);publish();event(item);
    try{
      let selected=false;
      for(const point of await ownedSnapshots(job,target)){
        const pin=await readArchivePoint(job,target,point);const packages=pin.packages.filter(entry=>entry.tenant_id===item.tenant_id);
        if(!packages.length||item.selector.package_id&&!packages.some(entry=>entry.package_id===item.selector.package_id))continue;
        const data=path.join(directory(item.request_id),'data');if(fs.existsSync(data))fs.rmSync(data,{recursive:true});ensurePrivateDirectory(data);
        const base='sources/'+archiveSourceId(job)+'/files';
        const include=point.paths[0]!.replace(/\/$/u,'')+'/'+base+'/tenants/'+item.tenant_id+'/**';
        await restoreSnapshot(target,job.config.tools??{},point.id,data,[include]);
        const root=path.join(restoredSnapshotRoot(data,point),base);const recovered=new ArchiveStore(root);
        for(const entry of packages){const observed=recovered.readPackage(item.tenant_id,entry.package_id);
          if(observed.receipt.root!==entry.root)failure('ARCHIVE_RECOVERY_INTEGRITY_FAILED');}
        if(!fulfills(recovered,item.tenant_id,item.selector)){fs.rmSync(data,{recursive:true});continue;}
        const missingPrimary=packages.some(entry=>{try{return primary.readPackage(item.tenant_id,entry.package_id).receipt.root!==entry.root;}catch{return true;}});
        if(missingPrimary){
          requireArchivePackages(loaded.config.state_directory,packages);
          const file=path.join(loaded.config.state_directory,'archive-recovery-status.json');
          writeJsonAtomic(file,{...JSON.parse(fs.readFileSync(file,'utf8')),needs_primary_repair:true});
        }
        item.archive_relative=path.relative(directory(item.request_id),root);item.snapshot_id=point.id;selected=true;break;
      }
      if(!selected)failure('ARCHIVE_RECOVERY_SOURCE_UNAVAILABLE');
      item.state='READY';item.code='ARCHIVE_RECOVERY_READY';
    }catch(error){item.state='FAILED';item.code=error instanceof BackupError?error.code:'ARCHIVE_RECOVERY_FAILED';
      const data=path.join(directory(item.request_id),'data');if(fs.existsSync(data))fs.rmSync(data,{recursive:true});}
    item.completed_at=clock().toISOString();item.expires_at=new Date(clock().getTime()+config.ttl_seconds*1000).toISOString();
    persist(item);publish();event(item);
  };
  const pump=()=>{
    if(running||stopping)return;
    running=(async()=>{for(const item of requests.values())if(!stopping&&item.state==='QUEUED')await work(item);})()
      .catch(()=>{stopping=true;process.stderr.write(JSON.stringify({schema:'isy.archive.recovery-error/v1',code:'ARCHIVE_RECOVERY_STATE_UNAVAILABLE'})+'\n');}).finally(()=>{running=null;});
  };
  const timer=setInterval(()=>{sweep();pump();},1000);timer.unref();sweep();pump();
  return {
    request(tenant:string,client:string,selector:RecoverySelector){
      if(stopping)failure('ARCHIVE_RECOVERY_UNAVAILABLE');archiveId(tenant);archiveId(client);
      if(Object.keys(selector).length!==1||!['package_id','blob_sha256','entity_id'].includes(Object.keys(selector)[0]!))failure('ARCHIVE_RECOVERY_REQUEST_INVALID');
      if(typeof Object.values(selector)[0]!=='string'||Object.values(selector)[0]==='')failure('ARCHIVE_RECOVERY_REQUEST_INVALID');
      if(selector.package_id)archiveId(selector.package_id);if(selector.entity_id)archiveId(selector.entity_id);
      if(selector.blob_sha256&&!/^[a-f0-9]{64}$/u.test(selector.blob_sha256))failure('ARCHIVE_RECOVERY_REQUEST_INVALID');
      sweep();
      for(const item of requests.values())if(item.tenant_id===tenant&&item.client_id===client){
        if(item.state==='READY'&&fulfills(storeFor(item),tenant,selector))return status(item);
        if(item.state==='QUEUED'||item.state==='RUNNING')return status(item);
      }
      if([...requests.values()].filter(item=>item.state!=='EXPIRED').length>=config.max_requests)failure('ARCHIVE_RECOVERY_BUSY');
      const item:RequestRecord={schema:'isy.archive.recovery/v1',request_id:crypto.randomUUID(),client_id:client,tenant_id:tenant,selector,
        state:'QUEUED',code:'ARCHIVE_RECOVERY_QUEUED',created_at:clock().toISOString(),completed_at:null,expires_at:null};
      requests.set(item.request_id,item);persist(item);publish();event(item);pump();return status(item);
    },
    status(tenant:string,client:string,id:string){sweep();return status(get(tenant,client,id));},
    result(tenant:string,client:string,id:string){sweep();return storeFor(get(tenant,client,id));},
    ready(tenant:string,client:string):ArchiveStore|null{
      sweep();const item=[...requests.values()].reverse().find(item=>item.tenant_id===tenant&&item.client_id===client&&item.state==='READY');
      return item?storeFor(item):null;
    },
    sweep,
    async close(){stopping=true;clearInterval(timer);if(running)await running;}
  };
}
export type ArchiveRecoveryManager=ReturnType<typeof createArchiveRecoveryManager>;
