import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn,spawnSync } from 'node:child_process';
import test from 'node:test';
import { loadServiceConfig,resolveJob } from '../../dist/config/jobs.js';
import { initializeRepository } from '../../dist/adapters/targets/restic.js';
import { EvidenceStore } from '../../dist/evidence/store.js';
import { runRestore } from '../../dist/operations/restore.js';
import { jobFixture,resticForFixture } from '../helpers/jobs.mjs';
import { secret } from '../helpers/fixture.mjs';

function find(root,name) {
  return fs.readdirSync(root,{ withFileTypes: true }).flatMap(entry=> {
    const file=path.join(root,entry.name);return entry.isDirectory()?find(file,name):entry.name===name?[file]:[];
  });
}
function sourceIdentity(root) {
  const hash=crypto.createHash('sha256');
  const visit=directory=> { for(const entry of fs.readdirSync(directory,{ withFileTypes:true }).sort((a,b)=>a.name.localeCompare(b.name))) {
    const file=path.join(directory,entry.name);if(entry.isDirectory())visit(file);else if(entry.isFile())hash.update(path.relative(root,file)).update(fs.readFileSync(file));
  } };
  visit(path.join(root,'backend/src'));
  for(const file of ['backend/package-lock.json','backend/tests/fixtures/documentArchiveKernel.js'])hash.update(fs.readFileSync(path.join(root,file)));
  return hash.digest('hex');
}
const enabled=Boolean(process.env.ISY_CORE_CONSUMER_IMAGE && (process.env.ARCHIVE_TEST_RESTIC || process.env.ISY_CAPTURE_TOOL_IMAGE));
async function sourceTransferFixture(t,smoke=false){
  const {startArchiveServer}=await import('../../dist/archive/server.js');
  const {ArchiveStore}=await import('../../dist/archive/store.js');
  const {archiveTelemetry}=await import('../../dist/archive/telemetry.js');
  const value=jobFixture(true);const core=fs.realpathSync(process.env.ISY_CORE_SOURCE_ROOT);
  const suffix=crypto.randomUUID().slice(0,8),pg='archive-transfer-pg-'+suffix,objects='archive-transfer-objects-'+suffix;
  const containers=[];let server;
  const docker=async args=>{
    const result=await new Promise((resolve,reject)=>{const child=spawn('docker',args,{stdio:['ignore','pipe','pipe']});let stdout='',stderr='';
      child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);child.once('error',reject);child.once('exit',code=>resolve({code,stdout,stderr}));});
    assert.equal(result.code,0,result.stderr);return (args[0]==='logs'?result.stdout+result.stderr:result.stdout).trim();
  };
  try{
    for(const [name,image,args] of [[pg,'postgres:16-alpine',['--env','POSTGRES_HOST_AUTH_METHOD=trust']],
      [objects,'minio/minio:latest',['--env','MINIO_ROOT_USER=synthetic','--env','MINIO_ROOT_PASSWORD=synthetic-only']]]){
      await docker(['run','--pull','never','--rm','-d','--name',name,'--network','devbranch_app-network',...args,image,...(name===objects?['server','/data']:[])]);containers.push(name);
    }
    const app=path.join(value.root,'application');fs.mkdirSync(app,{mode:0o700});
    const native=path.join(app,'native');fs.mkdirSync(native);
    // Reuse the installed PostgreSQL16 tools in the cached Debian image. Copy
    // their runtime libraries into this private fixture; no install/image build.
    const binaries='/usr/lib/postgresql/16/bin/pg_dump /usr/lib/postgresql/16/bin/pg_restore /usr/lib/postgresql/16/bin/psql';
    await docker(['run','--pull','never','--rm','--network','none','--user',`${process.getuid()}:${process.getgid()}`,
      '--mount',`type=bind,src=${native},dst=/native`,'--entrypoint','sh',process.env.ISY_CAPTURE_TOOL_IMAGE,'-c',
      `tar -chf /native/tools.tar ${binaries} $(ldd ${binaries} | awk '/=> \\// {print $3}' | sort -u)`]);
    const extracted=spawnSync('tar',['-xf',path.join(native,'tools.tar'),'-C',native],{encoding:'utf8'});assert.equal(extracted.status,0,extracted.stderr);
    const store=new ArchiveStore(value.archiveRoot);const archive={...value.config.archive,socket:path.join(app,'application.sock'),
      clients:[{id:'transition',token_file:secret(app,'token','synthetic-transition-token'),tenants:['00000000-0000-4000-8000-000000000001']}]};
    server=await startArchiveServer({archive,store,evidenceStore:new EvidenceStore(value.state),onEvent:archiveTelemetry(store,value.state)});
    const mounts=[['backend/src','/app/src'],['backend/tools','/app/tools'],['backend/db','/app/db'],['backend/tests/fixtures','/app/tests/fixtures'],
      ['shared','/app/shared'],['queue-lab','/queue-lab'],['devbranch/rxdb_schema','/app/rxdb_schema']]
      .flatMap(([from,to])=>['--mount',`type=bind,src=${path.join(core,from)},dst=${to},readonly`]);
    if(smoke){
      await server.close();server=null;
      const {runArchivePipelineSmoke}=await import('../helpers/archivePipelineSmoke.mjs');
      return await runArchivePipelineSmoke({t,value,core,app,native,pg,objects,docker,containers,mounts,archive});
    }
    const output=await docker(['run','--pull','never','--rm','--network','devbranch_app-network','--read-only',
      '--user',`${process.getuid()}:${process.getgid()}`,'--cap-drop','ALL','--security-opt','no-new-privileges','--tmpfs','/tmp:rw,nosuid,nodev,size=64m',...mounts,
      '--mount',`type=bind,src=${app},dst=${app}`,'--mount',`type=bind,src=${path.resolve('tests/helpers/coreSourceTransfer.cjs')},dst=/smoke/transfer.cjs,readonly`,
      '--env',`TRANSFER_FIXTURE_ROOT=${app}`,'--env',`TRANSFER_PG_HOST=${pg}`,'--env',`TRANSFER_OBJECT_HOST=${objects}`,
      ...(process.env.ISY_ARCHIVE_SQL_DELTA_OUTPUT?['--env','ISY_ARCHIVE_SQL_DELTA_OUTPUT=1']:[]),
      '--env',`LD_LIBRARY_PATH=${native}/lib/x86_64-linux-gnu`,'--env','NODE_ENV=test',process.env.ISY_CORE_CONSUMER_IMAGE,'node','/smoke/transfer.cjs']);
    const result=JSON.parse(output);assert.equal(result.result,'PASS');assert.equal(result.history_bodies_absent,true);assert.equal(result.original_preserved,true);
    if(process.env.ISY_ARCHIVE_SQL_DELTA_OUTPUT)fs.copyFileSync(path.join(app,'review-request-schema-delta.json'),process.env.ISY_ARCHIVE_SQL_DELTA_OUTPUT);
    t.diagnostic(output);
  }finally{
    if(server)await server.close();for(const name of containers.reverse()){
      await docker(['stop','--time','5',name]);if(name.startsWith('archive-smoke-core-'))await docker(['rm',name]);
    }value.cleanup();
  }
}
test('ARCH-12 populated source prepares current DB with real dump restore and archive-only history',{
  skip:!process.env.ISY_CORE_CONSUMER_IMAGE||!process.env.ISY_CAPTURE_TOOL_IMAGE,timeout:180000
},t=>sourceTransferFixture(t));
test('ARCH-SMOKE current SQL files and archive recover together through Core render and status',{
  skip:!process.env.ISY_CORE_CONSUMER_IMAGE||!process.env.ISY_CAPTURE_TOOL_IMAGE,timeout:360000
},t=>sourceTransferFixture(t,true));

test('Core adapter survives real daemon separate encrypted backups and cold archive recovery', { skip: !enabled,timeout: 180000 },async t=> {
  assert.ok(process.env.ISY_CORE_SOURCE_ROOT,'ISY_CORE_SOURCE_ROOT must identify the checked Core source');
  const core=fs.realpathSync(process.env.ISY_CORE_SOURCE_ROOT);const identity=sourceIdentity(core);
  const image=process.env.ISY_CORE_CONSUMER_IMAGE;
  const inspected=spawnSync('docker',['image','inspect',image,'--format','{{.Id}}'],{ encoding:'utf8' });
  assert.equal(inspected.status,0,'the supplied prebuilt consumer image must exist');
  const value=jobFixture(true);let child;let errors='';
  const app=path.join(value.root,'application');fs.mkdirSync(app,{mode:0o700});
  const tenant='00000000-0000-4000-8000-000000000001';
  value.config.archive.socket=path.join(app,'application.sock');
  value.config.archive.clients=[{ id:'core-consumer',token_file:secret(app,'token','synthetic-core-consumer'),tenants:[tenant] }];
  value.config.tools={ restic:await resticForFixture(value) };
  const probe=net.createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
  value.config.service={ heartbeat_interval_seconds:5,run_on_start:false,listen_address:'127.0.0.1',port };
  value.config.control={ enabled:true,socket:path.join(value.root,'control.sock'),owner_uid:process.getuid(),group_gid:process.getgid(),
    mode:'0660',max_receipt_page_size:25,installation_id:crypto.randomUUID(),allowed_commands:['backup'] };
  fs.writeFileSync(path.join(value.source,'current.txt'),'production-current-marker');
  const file=value.write();const loaded=loadServiceConfig(file);
  const wait=async condition=> { for(let n=0;n<1000;n++) { assert.equal(child.exitCode,null,errors);if(condition())return;await new Promise(resolve=>setTimeout(resolve,25)); }assert.fail('daemon readiness deadline exceeded'); };
  const start=async()=> { child=spawn(process.execPath,['dist/cli/main.js','serve','--config',file],{stdio:['ignore','ignore','pipe']});
    child.stderr.on('data',bytes=>{ errors=(errors+bytes).slice(-20000); });
    await wait(()=>fs.existsSync(value.config.archive.socket)&&fs.existsSync(value.config.control.socket)); };
  const stop=async()=> { if(child?.exitCode===null) {const exited=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGTERM');await exited;assert.equal(child.exitCode,0,errors);} };
  const request=(route,body)=>new Promise((resolve,reject)=> {
    const req=http.request({socketPath:value.config.control.socket,path:route,method:body?'POST':'GET',headers:body?{'content-type':'application/json'}:{}},res=> {
      const chunks=[];res.on('data',bytes=>chunks.push(bytes));res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(Buffer.concat(chunks))}));
    });req.on('error',reject);req.end(body?JSON.stringify(body):undefined);
  });
  const consumer=async mode=> {
    const mounts=[['backend/src','/app/src'],['backend/tests/fixtures','/app/tests/fixtures'],['shared','/shared'],['shared','/app/shared'],['queue-lab','/queue-lab'],['devbranch/rxdb_schema','/app/rxdb_schema']]
      .flatMap(([from,to])=>['--mount',`type=bind,src=${path.join(core,from)},dst=${to},readonly`]);
    const args=['run','--rm','--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges',
      '--user',`${process.getuid()}:${process.getgid()}`,'--tmpfs','/tmp:rw,nosuid,nodev,size=64m',...mounts,
      '--mount',`type=bind,src=${app},dst=/run/core-archive`,
      '--mount',`type=bind,src=${path.resolve('tests/helpers/coreArchiveConsumer.cjs')},dst=/smoke/consumer.cjs,readonly`,
      '--env','NODE_ENV=test','--env','JWT_SECRET=synthetic-consumer-secret','--env','REFRESH_TOKEN_SECRET=synthetic-consumer-refresh',
      '--env','MINIO_ROOT_USER=synthetic','--env','MINIO_ROOT_PASSWORD=synthetic-only','--env','SCHEMA_CONFIG_FILE=/app/rxdb_schema/config.json',
      inspected.stdout.trim(),'node','/smoke/consumer.cjs',mode];
    const result=await new Promise((resolve,reject)=> {
      const proc=spawn('docker',args,{stdio:['ignore','pipe','pipe']});let stdout='',stderr='';
      proc.stdout.on('data',b=>{stdout=(stdout+b).slice(-20000);});proc.stderr.on('data',b=>{stderr=(stderr+b).slice(-20000);});
      proc.on('error',reject);proc.on('exit',code=>resolve({code,stdout,stderr}));
    });
    assert.equal(result.code,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),{result:'PASS',revisions:2});
  };
  try {
    for(const job of value.config.jobs) {const selected=resolveJob(loaded,job.id);await initializeRepository(selected.config.targets[0],selected.config.tools);}
    await start();await consumer('write');
    const refs=fs.readFileSync(path.join(app,'revision-locators.json'));fs.writeFileSync(path.join(value.source,'revision-locators.json'),refs);
    for(const job of value.config.jobs) {
      const command={schema:'isy.backup.command/v2',job_id:job.id,command_id:crypto.randomUUID(),idempotency_key:crypto.randomUUID(),
        installation_id:value.config.control.installation_id,command_digest:'sha256:'+'a'.repeat(64),action:'backup',payload:{},
        expected_config_sha256:loaded.sha256,required_capability:'backup.jobs.run.v2',issued_at:new Date().toISOString(),expires_at:new Date(Date.now()+60000).toISOString()};
      const result=await request('/v2/commands/backup',command);assert.equal(result.status,200);assert.equal(result.body.state,'SUCCEEDED',JSON.stringify(result.body));
    }
    await stop();
    for(const jobId of ['production-data','revision-archive']) {
      const selected=resolveJob(loaded,jobId);const receipt=new EvidenceStore(selected.config.state_directory).latestReceipt(item=>item.operation.kind==='backup');
      assert.equal(receipt.result,'PASS');assert.equal(receipt.targets[0].verification,'READ_DATA');
      const output=path.join(value.root,'restore-'+jobId);await runRestore(selected.config,selected.config.targets[0],receipt.targets[0].snapshot_id,output);
      const manifest=find(output,'manifest.json');assert.equal(manifest.length,1);const restored=path.dirname(manifest[0]);
      const source=path.join(restored,jobId==='production-data'?'sources/files/files':'sources/archive/files');
      const destination=jobId==='production-data'?value.source:value.archiveRoot;
      fs.renameSync(destination,destination+'.lost');fs.renameSync(source,destination);
      if(jobId==='production-data') {
        assert.deepEqual(fs.readdirSync(destination).sort(),['current.txt','revision-locators.json']);
        assert.equal(fs.readFileSync(path.join(destination,'current.txt'),'utf8'),'production-current-marker');
        assert.equal(find(destination,'kernel.json').length,0);assert.equal(find(destination,'archive-capture.json').length,0);
        assert.equal(fs.readFileSync(path.join(destination,'revision-locators.json'),'utf8').includes('Reason 0'),false);
      }
    }
    fs.rmSync(path.join(app,'revision-locators.json'));
    fs.copyFileSync(path.join(value.source,'revision-locators.json'),path.join(app,'revision-locators.json'));
    await start();await consumer('read');
    const status=await request('/v2/observations/current');assert.equal(status.status,200);
    assert.deepEqual(status.body.jobs.map(job=>[job.job_id,job.result]),[['production-data','PASS'],['revision-archive','PASS']]);
    assert.equal(status.body.archive.package_count,17);assert.equal(status.body.archive.tenant_count,1);
    assert.equal(status.body.archive.integrity,'VERIFIED');assert.equal(status.body.archive.last_error,null);
    for(const prohibited of [value.root,tenant,'Reason 0','historical-input-0','synthetic-core-consumer'])assert.equal(JSON.stringify(status.body).includes(prohibited),false);
    assert.equal(sourceIdentity(core),identity,'Core consumer source must remain unchanged during the test');
    t.diagnostic(JSON.stringify({core_source_sha256:identity,consumer_image:inspected.stdout.trim(),packages:17,jobs:2,recovered_workorder_closures:1,recovered_revisions:2,recovered_reproduction_receipts:2,recovered_access_receipts:2,recovered_terminal_receipts:4,recovered_acceptance_receipts:1,recovered_manual_receipts:1}));
  } finally {await stop();value.cleanup();}
});

// This adds actual SQL/object recovery to the archive consumer detector above.
// It uses cached tool images and test-owned containers on the devbranch network.
test('ARCH-06 real Core pause captures and restores matching PostgreSQL and MinIO data',{
  skip:!process.env.ISY_CORE_CONSUMER_IMAGE||!process.env.ISY_CAPTURE_TOOL_IMAGE,timeout:180000
},async t=>{
  const {executable}=await import('../helpers/fixture.mjs');
  const {runJobBackup}=await import('../../dist/operations/jobs.js');
  const value=jobFixture(false);const core=fs.realpathSync(process.env.ISY_CORE_SOURCE_ROOT);
  const suffix=crypto.randomUUID().slice(0,8);const pg='archive-capture-pg-'+suffix,objects='archive-capture-minio-'+suffix;
  const helper='archive-capture-core-'+suffix;const containers=[];
  const network='devbranch_app-network';const toolImage=process.env.ISY_CAPTURE_TOOL_IMAGE;
  const docker=async args=>{
    const result=await new Promise((resolve,reject)=>{
      const child=spawn('docker',args,{stdio:['ignore','pipe','pipe']});let stdout='',stderr='';
      child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);child.on('error',reject);
      child.on('exit',code=>resolve({code,stdout,stderr}));
    });assert.equal(result.code,0,result.stderr);return (args[0]==='logs'?result.stdout+result.stderr:result.stdout).trim();
  };
  const start=async(name,args)=>{await docker(['run','--pull','never','--rm','-d','--name',name,'--network',network,...args]);containers.push(name);};
  const wait=async name=>{for(let n=0;n<600;n++){
    if(fs.existsSync(path.join(value.root,name)))return;
    if(n%40===0){const state=await docker(['inspect',helper,'--format','{{.State.Running}}']);
      assert.equal(state,'true',await docker(['logs',helper]));}
    await new Promise(resolve=>setTimeout(resolve,50));
  }assert.fail('fixture deadline: '+name);};
  // Wrapper scripts preserve the adapter's native command and evidence. All
  // repository/password/dump paths stay inside this test-owned mounted root.
  const wrapper=(binary,before='')=>executable(value.root,binary,`#!/usr/bin/env node
const fs=require('node:fs'),cp=require('node:child_process');
${before}
const args=['run','--pull','never','--rm','--user',${JSON.stringify(process.getuid()+':'+process.getgid())},'--network',${JSON.stringify(network)},'--mount',${JSON.stringify('type=bind,src='+value.root+',dst='+value.root)},
  ...['PGPASSFILE','RESTIC_PASSWORD_FILE','RESTIC_CACHE_DIR','TMPDIR'].flatMap(k=>process.env[k]?['--env',k]:[]),'--entrypoint',${JSON.stringify(binary)},${JSON.stringify(toolImage)},...process.argv.slice(2)];
const r=cp.spawnSync('docker',args,{stdio:'inherit',env:process.env});process.exit(r.status??1);
`);
  try{
    await start(pg,['--env','POSTGRES_HOST_AUTH_METHOD=trust','postgres:16-alpine']);
    await start(objects,['--env','MINIO_ROOT_USER=synthetic','--env','MINIO_ROOT_PASSWORD=synthetic-only','minio/minio:latest','server','/data']);
    const mounts=[['backend/src','/app/src'],['shared','/app/shared']].flatMap(([from,to])=>['--mount',`type=bind,src=${path.join(core,from)},dst=${to},readonly`]);
    await start(helper,['--user',process.getuid()+':'+process.getgid(),...mounts,'--mount',`type=bind,src=${value.root},dst=${value.root}`,
      '--mount',`type=bind,src=${path.resolve('tests/helpers/coreCaptureConsumer.cjs')},dst=/smoke/capture.cjs,readonly`,
      '--env','CAPTURE_FIXTURE_ROOT='+value.root,'--env','CAPTURE_PG_HOST='+pg,'--env','CAPTURE_MINIO_HOST='+objects,
      process.env.ISY_CORE_CONSUMER_IMAGE,'node','/smoke/capture.cjs']);
    await wait('consumer-ready');
    const pgpass=secret(value.root,'pgpass','*:*:*:*:synthetic-only');
    const rclone=secret(value.root,'rclone.conf',`[capture]\ntype = s3\nprovider = Minio\naccess_key_id = synthetic\nsecret_access_key = synthetic-only\nendpoint = http://${objects}:9000\n`);
    const token=secret(value.root,'capture-token','synthetic-capture-token');
    const marker=JSON.stringify(path.join(value.root,'start-write')),blocked=JSON.stringify(path.join(value.root,'writes-blocked'));
    value.config.tools={restic:wrapper('restic'),pg_restore:wrapper('pg_restore'),rclone:wrapper('rclone'),
      pg_dump:wrapper('pg_dump',`fs.writeFileSync(${marker},'start');for(let n=0;!fs.existsSync(${blocked});n++){if(n===300)throw new Error('writes were not blocked');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,20);}`)};
    value.config.jobs[0].sources=[
      {id:'database',type:'postgres',required:true,host:pg,port:5432,database:'postgres',username:'postgres',password_file:pgpass},
      {id:'objects',type:'s3',required:true,remote:'capture:capture-files',config_file:rclone}
    ];
    value.config.jobs[0].consistency={strategy:'quiesced',socket:path.join(value.root,'capture.sock'),token_file:token,max_pause_seconds:120};
    const loaded=loadServiceConfig(value.write());const selected=resolveJob(loaded,'production-data');
    await initializeRepository(selected.config.targets[0],selected.config.tools);
    const result=await runJobBackup(loaded,'production-data');assert.equal(result.receipt.result,'PASS',JSON.stringify(result.receipt.findings));
    await wait('writes-resumed');
    const snapshot=result.receipt.targets[0].snapshot_id;assert.match(snapshot,/^[a-f0-9]{64}$/u);
    const output=path.join(value.root,'restored');await runRestore(selected.config,selected.config.targets[0],snapshot,output);
    const manifests=find(output,'manifest.json');assert.equal(manifests.length,1);const staged=path.dirname(manifests[0]);
    const manifest=JSON.parse(fs.readFileSync(manifests[0],'utf8'));assert.equal(manifest.consistency.state,'RESUMED');
    const dump=path.join(staged,'sources/database/database.dump');
    const restoredObjects=path.join(staged,'sources/objects/objects');
    await docker(['exec',pg,'createdb','-U','postgres','recovered']);
    await docker(['run','--pull','never','--rm','--network',network,'--mount',`type=bind,src=${value.root},dst=${value.root}`,
      '--entrypoint','pg_restore',toolImage,'--host',pg,'--username','postgres','--dbname','recovered','--no-owner','--no-privileges',dump]);
    const sql=await docker(['exec',pg,'psql','-U','postgres','-d','recovered','-Atc',"SELECT row_to_json(d) FROM public.current_document d"]);
    const row=JSON.parse(sql);assert.equal(row.version,1);const bytes=fs.readFileSync(path.join(restoredObjects,row.file_key));
    assert.equal(bytes.toString(),'version-one');assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),row.content_sha256);
    for(const action of [['copy',restoredObjects,'capture:recovered-files','--checksum'],['check',restoredObjects,'capture:recovered-files','--download']]){
      await docker(['run','--pull','never','--rm','--user',process.getuid()+':'+process.getgid(),'--network',network,
        '--mount',`type=bind,src=${value.root},dst=${value.root}`,'--entrypoint','rclone',toolImage,...action,'--config',rclone]);
    }
    const current=await docker(['exec',pg,'psql','-U','postgres','-Atc','SELECT version FROM public.current_document']);assert.equal(current,'2');
    t.diagnostic(JSON.stringify({result:'PASS',sources:['pg_dump','rclone-copy-check'],restored_database:'recovered',matching_objects:1,recovered_object_bucket:'recovered-files',writes_resumed:true,snapshot_id:snapshot}));
  }catch(error){
    if(containers.includes(helper))t.diagnostic(await docker(['logs',helper]));
    throw error;
  }finally{
    for(const name of containers.reverse())await docker(['stop','--time','5',name]);value.cleanup();
  }
});
