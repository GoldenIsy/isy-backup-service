import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {loadServiceConfig,resolveJob} from '../../dist/config/jobs.js';
import {initializeRepository,restoreSnapshot} from '../../dist/adapters/targets/restic.js';
import {runJobBackup} from '../../dist/operations/jobs.js';
import {runPairedRestore} from '../../dist/operations/pairedRestore.js';
import {runJobRetention} from '../../dist/operations/jobRetention.js';
import {ownedSnapshots} from '../../dist/archive/recovery.js';
import {verifyArchiveCapture} from '../../dist/archive/capture.js';
import {ArchiveStore} from '../../dist/archive/store.js';
import {EvidenceStore} from '../../dist/evidence/store.js';
import {executable,secret} from './fixture.mjs';
import {jobFixture,resticForFixture} from './jobs.mjs';

function find(root,name){return fs.readdirSync(root,{withFileTypes:true}).flatMap(item=>item.isDirectory()?find(path.join(root,item.name),name):item.name===name?[path.join(root,item.name)]:[]);}
export async function runArchivePipelineSmoke({t,value,core,app,native,pg,objects,docker,containers,mounts,archive}){
  const network='devbranch_app-network',toolImage=process.env.ISY_CAPTURE_TOOL_IMAGE;
  const helper='archive-smoke-core-'+crypto.randomUUID().slice(0,8),restoredPg=pg+'-recovered',restoredObjects=objects+'-recovered';
  let daemon;let errors='';
  const wrapper=binary=>executable(value.root,'smoke-'+binary,`#!/usr/bin/env node
const cp=require('node:child_process');const result=cp.spawnSync('docker',['run','--pull','never','--rm','--network',${JSON.stringify(network)},'--user',${JSON.stringify(process.getuid()+':'+process.getgid())},
'--mount',${JSON.stringify('type=bind,src='+value.root+',dst='+value.root)},...['PGPASSFILE','RESTIC_PASSWORD_FILE','RESTIC_CACHE_DIR','TMPDIR'].flatMap(key=>process.env[key]?['--env',key]:[]),
'--entrypoint',${JSON.stringify(binary)},${JSON.stringify(toolImage)},...process.argv.slice(2)],{stdio:'inherit',env:process.env});process.exit(result.status??1);
`);
  const wait=async name=>{for(let n=0;n<6000;n++){if(fs.existsSync(path.join(app,name)))return;
    if(n%100===0&&containers.includes(helper))assert.equal(await docker(['inspect',helper,'--format','{{.State.Running}}']),'true',await docker(['logs',helper]));
    await new Promise(resolve=>setTimeout(resolve,50));}assert.fail('smoke deadline: '+name);};
  const stopDaemon=async()=>{if(daemon?.exitCode===null){const done=new Promise(resolve=>daemon.once('exit',resolve));daemon.kill('SIGTERM');await done;assert.equal(daemon.exitCode,0,errors);}};
  const request=(route,body=null,token=null,socket=value.config.control.socket)=>new Promise((resolve,reject)=>{
    const req=http.request({socketPath:socket,path:route,method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})}},res=>{
      const chunks=[];res.on('data',bytes=>chunks.push(bytes));res.on('end',()=>{try{resolve({status:res.statusCode,body:JSON.parse(Buffer.concat(chunks))});}catch(error){reject(error);}});});req.on('error',reject);req.end(body?JSON.stringify(body):undefined);
  });
  const observed=async predicate=>{for(let n=0;n<240;n++){const result=(await request('/v2/observations/current')).body;
    if(predicate(result))return result;await new Promise(resolve=>setTimeout(resolve,50));}assert.fail('next service heartbeat did not publish the expected archive state');};
  const startDaemon=async file=>{daemon=spawn(process.execPath,['dist/cli/main.js','serve','--config',file],{stdio:['ignore','ignore','pipe'],
    env:{...process.env,ISY_BACKUP_IMAGE_DIGEST:'sha256:'+'1'.repeat(64),ISY_BACKUP_SOURCE_REVISION:'archive-normal-devbranch-smoke'}});
    daemon.stderr.on('data',b=>errors=(errors+b).slice(-8000));for(let n=0;n<500;n++){
      assert.equal(daemon.exitCode,null,errors);
      try{const status=await request('/v2/observations/current');if(status.status===200)return;}catch{}
      await new Promise(resolve=>setTimeout(resolve,25));}assert.fail('backup daemon readiness');};
  const stopOwned=async name=>{await docker(['stop','--time','5',name]);containers.splice(containers.indexOf(name),1);};
  try{
    const tools={restic:wrapper('restic'),pg_dump:wrapper('pg_dump'),pg_restore:wrapper('pg_restore'),rclone:wrapper('rclone')};
    // An archive-free consumer runs its own real encrypted round trip first.
    const baseline=jobFixture(false);try{
      baseline.config.tools={restic:await resticForFixture(baseline)};fs.writeFileSync(path.join(baseline.source,'baseline.txt'),'backup-only-current');
      const loaded=loadServiceConfig(baseline.write()),job=resolveJob(loaded,'production-data');await initializeRepository(job.config.targets[0],job.config.tools);
      const result=await runJobBackup(loaded,'production-data');assert.equal(result.receipt.result,'PASS');
      const output=path.join(baseline.root,'restored');await restoreSnapshot(job.config.targets[0],job.config.tools,result.receipt.targets[0].snapshot_id,output);
      assert.equal(fs.readFileSync(find(output,'baseline.txt')[0],'utf8'),'backup-only-current');assert.equal('archive' in baseline.config,false);
    }finally{baseline.cleanup();}
    const probe=net.createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
    const rclone=secret(value.root,'smoke-rclone.conf',`[capture]\ntype = s3\nprovider = Minio\naccess_key_id = synthetic\nsecret_access_key = synthetic-only\nendpoint = http://${objects}:9000\n`);
    value.config.tools=tools;value.config.archive={...archive,recovery:{directory:path.join(value.root,'tenant-recovery'),target_id:'offsite',ttl_seconds:60,max_requests:4},clients:[...archive.clients,
      {id:'tenant-b',token_file:secret(app,'token-b','synthetic-b-only'),tenants:['tenant-b']}]};
    value.config.service={heartbeat_interval_seconds:5,run_on_start:false,listen_address:'127.0.0.1',port};
    value.config.control={enabled:true,socket:path.join(app,'control.sock'),owner_uid:process.getuid(),group_gid:process.getgid(),mode:'0660',max_receipt_page_size:25,
      installation_id:crypto.randomUUID(),allowed_commands:['backup']};
    value.config.jobs[0].sources=[{id:'database',type:'postgres',required:true,host:pg,port:5432,database:'current',username:'postgres',password_file:secret(value.root,'smoke-pgpass','*:*:*:*:synthetic-only')},
      {id:'objects',type:'s3',required:true,remote:'capture:capture-current',config_file:rclone}];
    value.config.jobs[0].consistency={strategy:'quiesced',socket:path.join(app,'capture.sock'),token_file:secret(app,'capture-token','synthetic-capture-token'),max_pause_seconds:180,archive_references:true};
    const file=value.write(),loaded=loadServiceConfig(file),production=resolveJob(loaded,'production-data'),archived=resolveJob(loaded,'revision-archive');
    for(const job of [production,archived])await initializeRepository(job.config.targets[0],job.config.tools);
    await startDaemon(file);
    const command=async id=>{const result=await request('/v2/commands/backup',{schema:'isy.backup.command/v2',job_id:id,command_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),
      installation_id:value.config.control.installation_id,command_digest:'sha256:'+'a'.repeat(64),action:'backup',payload:{},expected_config_sha256:loaded.sha256,
      required_capability:'backup.jobs.run.v2',issued_at:new Date().toISOString(),expires_at:new Date(Date.now()+120000).toISOString()});assert.equal(result.status,200);return result.body;};
    // The first point becomes obsolete once00/01 is imported. It remains a real
    // encrypted recovery point until the covering restore has qualified rotation.
    assert.equal((await command('revision-archive')).state,'SUCCEEDED');
    const observations=[];
    await docker(['run','--pull','never','-d','--name',helper,'--network',network,'--read-only','--user',`${process.getuid()}:${process.getgid()}`,
      '--cap-drop','ALL','--security-opt','no-new-privileges','--tmpfs','/tmp:rw,nosuid,nodev,size=64m',...mounts,
      '--mount',`type=bind,src=${app},dst=${app}`,'--mount',`type=bind,src=${path.resolve('tests/helpers/coreSourceTransfer.cjs')},dst=/smoke/transfer.cjs,readonly`,
      '--mount',`type=bind,src=${path.resolve('tests/helpers/archiveSmokeConsumer.cjs')},dst=/smoke/archiveSmokeConsumer.cjs,readonly`,
      '--env','TRANSFER_SMOKE=1','--env',`TRANSFER_FIXTURE_ROOT=${app}`,'--env',`TRANSFER_PG_HOST=${pg}`,'--env',`TRANSFER_OBJECT_HOST=${objects}`,
      '--env',`TRANSFER_RESTORE_PG_HOST=${restoredPg}`,'--env',`TRANSFER_RESTORE_OBJECT_HOST=${restoredObjects}`,
      '--env',`LD_LIBRARY_PATH=${native}/lib/x86_64-linux-gnu`,'--env','NODE_ENV=test','--env','SCHEMA_CONFIG_FILE=/app/rxdb_schema/config.json',
      process.env.ISY_CORE_CONSUMER_IMAGE,'node','/smoke/transfer.cjs']);containers.push(helper);
    await docker(['network','connect','devbranch_historic-render-control-network',helper]);await wait('smoke-ready');
    const tenantBBytes=Buffer.from('tenant-b-archive-only');const sha=crypto.createHash('sha256').update(tenantBBytes).digest('hex');
    // The actual application API is used for the second tenant too.
    const put=await new Promise((resolve,reject)=>{const req=http.request({socketPath:archive.socket,path:'/v1/tenants/tenant-b/blobs/'+sha,method:'PUT',headers:{authorization:'Bearer synthetic-b-only'}},res=>{res.resume();res.once('end',()=>resolve(res.statusCode));});req.on('error',reject);req.end(tenantBBytes);});assert.equal(put,200);
    assert.equal((await request('/v1/tenants/tenant-b/packages',{schema:'isy.archive.package/v1',tenant_id:'tenant-b',entity_id:'private-b',package_id:'private-b-00',generation:0,predecessor_root:null,metadata:{},objects:[{name:'source',sha256:sha,bytes:tenantBBytes.length}]},'synthetic-b-only',archive.socket)).status,200);
    assert.equal((await request('/v1/tenants/00000000-0000-4000-8000-000000000001/packages',null,'synthetic-b-only',archive.socket)).status,403);
    const captured=await command('production-data');
    const captureReceipt=new EvidenceStore(production.config.state_directory).operation(captured.operation_id);
    assert.equal(captured.state,'SUCCEEDED',JSON.stringify({code:captured.code,
      findings:captureReceipt?.finding_codes}));
    const repo=archived.config.targets[0].repository;fs.renameSync(repo,repo+'.held');fs.writeFileSync(repo,'synthetic target unavailable');
    assert.equal((await command('revision-archive')).state,'FAILED');
    const failed=(await request('/v2/observations/current')).body;observations.push(failed);
    assert.deepEqual(failed.jobs.map(job=>[job.job_id,job.result]),[['production-data','PASS'],['revision-archive','FAIL']]);
    fs.unlinkSync(repo);fs.renameSync(repo+'.held',repo);assert.equal((await command('revision-archive')).state,'SUCCEEDED');
    observations.push((await request('/v2/observations/current')).body);
    const prodReceipt=new EvidenceStore(production.config.state_directory).latestReceipt(item=>item.operation.kind==='backup');
    const archiveReceipt=new EvidenceStore(archived.config.state_directory).latestReceipt(item=>item.operation.kind==='backup');
    fs.writeFileSync(path.join(app,'capture-complete'),'done');await wait('source-disconnected');
    await stopDaemon();await stopOwned(pg);await stopOwned(objects);fs.renameSync(value.archiveRoot,value.archiveRoot+'.lost');
    const pair=await runPairedRestore(loaded,{productionTarget:'offsite',productionSnapshot:prodReceipt.targets[0].snapshot_id,archiveTarget:'offsite',output:path.join(value.root,'pair')});
    assert.equal(pair.result,'PASS');assert.equal(pair.required_roots,4);
    const prodDump=path.join(pair.production_directory,'sources/database/database.dump'),currentFiles=path.join(pair.production_directory,'sources/objects/objects');
    // Inspect the real SQL dump, not just its source directory names.
    const textDump=path.join(value.root,'restored-data.sql');await docker(['run','--pull','never','--rm','--network','none','--mount',`type=bind,src=${value.root},dst=${value.root}`,
      '--entrypoint','pg_restore',toolImage,'--data-only','--file',textDump,prodDump]);
    assert.equal(fs.readFileSync(textDump,'utf8').includes('historical-input-0'),false);
    for(const snapshot of new ArchiveStore(pair.archive_directory).listPackages('00000000-0000-4000-8000-000000000001'))
      for(const object of snapshot.manifest.objects)assert.equal(new ArchiveStore(pair.archive_directory).readBlob('00000000-0000-4000-8000-000000000001',object.sha256).includes(Buffer.from('current-only-marker')),false);
    fs.renameSync(pair.archive_directory,value.archiveRoot);
    for(const [name,image,args] of [[restoredPg,'postgres:16-alpine',['--env','POSTGRES_HOST_AUTH_METHOD=trust']],
      [restoredObjects,'minio/minio:latest',['--env','MINIO_ROOT_USER=synthetic','--env','MINIO_ROOT_PASSWORD=synthetic-only']]]){
      await docker(['run','--pull','never','--rm','-d','--name',name,'--network',network,...args,image,...(name===restoredObjects?['server','/data']:[])]);containers.push(name);
    }
    for(let n=0;n<100;n++){try{await docker(['exec',restoredPg,'pg_isready','-h','127.0.0.1','-U','postgres']);break;}catch{await new Promise(resolve=>setTimeout(resolve,100));}}
    await docker(['exec',restoredPg,'createdb','-h','127.0.0.1','-U','postgres','recovered']);
    await docker(['run','--pull','never','--rm','--network',network,'--mount',`type=bind,src=${value.root},dst=${value.root}`,'--entrypoint','pg_restore',toolImage,
      '--host',restoredPg,'--username','postgres','--dbname','recovered','--no-owner','--no-privileges',prodDump]);
    const recoveredConfig=secret(value.root,'recovered-rclone.conf',fs.readFileSync(rclone,'utf8').replace(objects+':9000',restoredObjects+':9000'));
    for(const action of [['copy',currentFiles,'capture:recovered-current','--checksum'],['check',currentFiles,'capture:recovered-current','--download']])await docker(['run','--pull','never','--rm','--network',network,
      '--mount',`type=bind,src=${value.root},dst=${value.root}`,'--entrypoint','rclone',toolImage,...action,'--config',recoveredConfig]);
    await startDaemon(file);fs.writeFileSync(path.join(app,'pair-restored'),'done');await wait('render-passed');
    const before=await ownedSnapshots(archived,archived.config.targets[0]);assert.equal(before.length,2);
    assert.equal((await runJobRetention(loaded,'revision-archive',archived.config.targets[0])).result,'PASS');
    assert.equal((await ownedSnapshots(archived,archived.config.targets[0])).length,1);
    const store=new ArchiveStore(value.archiveRoot),tenant='00000000-0000-4000-8000-000000000001';
    const source=store.listPackages(tenant).find(item=>item.manifest.metadata.kind==='SOURCE');
    const missing=source.manifest.objects.find(item=>item.name==='metadata/kernel.json').sha256;
    fs.unlinkSync(path.join(value.archiveRoot,'tenants',tenant,'blobs',missing));fs.writeFileSync(path.join(app,'request-recovery'),'go');await wait('recovery-passed');
    const recovered=await observed(item=>item.archive.recovery?.needs_primary_repair===true);assert.equal(recovered.archive.recovery.ready,1);observations.push(recovered);
    // Explicit fixture-operator repair from a freshly verified offsite restore;
    // user retrieval itself never promotes bytes into primary storage.
    const repair=path.join(value.root,'repair');await restoreSnapshot(archived.config.targets[0],archived.config.tools,archiveReceipt.targets[0].snapshot_id,repair);
    const repairRoot=path.dirname(find(repair,'archive-capture.json')[0]);verifyArchiveCapture(repairRoot);
    fs.copyFileSync(path.join(repairRoot,'tenants',tenant,'blobs',missing),path.join(value.archiveRoot,'tenants',tenant,'blobs',missing));
    assert.equal((await command('revision-archive')).state,'SUCCEEDED');const repaired=(await request('/v2/observations/current')).body;
    assert.equal(repaired.archive.recovery.needs_primary_repair,false);observations.push(repaired);
    fs.writeFileSync(path.join(app,'observations.json'),JSON.stringify(observations),{mode:0o600});await wait('smoke-consumer-result.json');
    assert.equal(JSON.parse(fs.readFileSync(path.join(app,'smoke-consumer-result.json'),'utf8')).result,'PASS');
    const evidence=path.resolve('tmp/archive-slices/final-smoke');fs.mkdirSync(evidence,{recursive:true,mode:0o700});
    for(const name of ['saas-observations.json','old-document.pdf','old-document.docx','smoke-consumer-result.json'])fs.copyFileSync(path.join(app,name),path.join(evidence,name));
    const result={result:'PASS',backup_only:true,migration:true,paired_sql_files:true,required_roots:4,separate_repositories:true,cold_history:true,
      render_revision_00:true,rotation:true,tenant_isolation:true,tenant_recovery:true,archive_failure_retry:true,core_wire_observations:observations.length,
      saas_observations_sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(evidence,'saas-observations.json'))).digest('hex')};
    fs.writeFileSync(path.join(evidence,'result.json'),JSON.stringify(result,null,2)+'\n');t.diagnostic(JSON.stringify(result));
  }catch(error){if(containers.includes(helper))t.diagnostic(await docker(['logs',helper]));throw error;}
  finally{await stopDaemon();}
}
