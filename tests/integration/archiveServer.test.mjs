import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { startArchiveServer } from '../../dist/archive/server.js';
import { ArchiveStore } from '../../dist/archive/store.js';
import { EvidenceStore } from '../../dist/evidence/store.js';
import { archiveTelemetry, readArchiveStatus } from '../../dist/archive/telemetry.js';
import { fixture, secret } from '../helpers/fixture.mjs';

test('ARCH-04 private archive saves lists and reads only the authenticated client tenant', async () => {
  const value = fixture(); let server;
  try {
    const socket = path.join(value.root, 'archive.sock');
    const store = new ArchiveStore(path.join(value.root, 'archive'));
    const events = [];
    const purgeCalls=[];
    const telemetry = archiveTelemetry(store, value.state);
    server = await startArchiveServer({ archive: { enabled: true, root: store.root, socket,
      max_unprotected_age_seconds: 86400, clients: [
        { id: 'app-a', token_file: secret(value.root, 'token-a', 'synthetic-a'), tenants: ['tenant-a'] },
        { id: 'app-b', token_file: secret(value.root, 'token-b', 'synthetic-b'), tenants: ['tenant-b'] }
      ] }, store, evidenceStore: new EvidenceStore(value.state), onEvent: event => { events.push(event); telemetry(event); },
      purgeProtection:async(client,tenant,operation,input)=>{purgeCalls.push({client,tenant,operation,input});return {state:'PROTECTED'};} });
    const request = (method, route, token, bytes, uploadId) => new Promise((resolve, reject) => {
      const req = http.request({ socketPath: socket, method, path: route,
        headers: { authorization: 'Bearer ' + token,...(uploadId?{'x-archive-upload-id':uploadId}:{}) } }, response => {
        const chunks = []; response.on('data', data => chunks.push(data));
        response.on('end', () => resolve({ status: response.statusCode, bytes: Buffer.concat(chunks) }));
      });
      req.on('error', reject); req.end(bytes);
    });
    let hashA;
    for (const [tenant, token, text] of [['tenant-a', 'synthetic-a', 'revision A'], ['tenant-b', 'synthetic-b', 'revision B']]) {
      const bytes = Buffer.from(text); const hash = crypto.createHash('sha256').update(bytes).digest('hex');
      if (tenant === 'tenant-a') hashA = hash;
      assert.equal((await request('POST', `/v1/tenants/${tenant}/uploads/synthetic-upload`, token)).status,200);
      assert.equal((await request('PUT', `/v1/tenants/${tenant}/blobs/${hash}`, token, bytes,'synthetic-upload')).status, 200);
      const manifest = { schema: 'isy.archive.package/v1', package_id: 'same-document-r00', tenant_id: tenant,
        entity_id: 'same-document', generation: 0, predecessor_root: null, metadata: { reason: 'First release' },
        objects: [{ name: 'source', sha256: hash, bytes: bytes.length }] };
      const committed = await request('POST', `/v1/tenants/${tenant}/packages`, token, JSON.stringify(manifest),'synthetic-upload');
      assert.equal(committed.status, 200, committed.bytes.toString());
    }
    const history = await request('GET', '/v1/tenants/tenant-a/packages?entity_id=same-document', 'synthetic-a');
    assert.equal(history.status, 200);
    const page = JSON.parse(history.bytes.toString());
    assert.equal(page.packages.length, 1);
    assert.equal(page.packages[0].manifest.tenant_id, 'tenant-a');
    assert.equal((await request('GET', '/v1/tenants/tenant-a/packages?after=missing-cursor', 'synthetic-a')).status, 400);
    const forbidden = await request('GET', '/v1/tenants/tenant-b/packages/same-document-r00', 'synthetic-a');
    assert.equal(forbidden.status, 403);
    assert.equal(JSON.parse(forbidden.bytes.toString()).code, 'ARCHIVE_TENANT_FORBIDDEN');
    const forbiddenProtection=await request('POST','/v1/tenants/tenant-b/protection','synthetic-a',
      JSON.stringify({schema:'isy.archive.protection-request/v1',target_id:'offsite',packages:[{package_id:'r00',root:'a'.repeat(64)}]}));
    assert.equal(forbiddenProtection.status,403);
    assert.equal((await request('POST','/v1/tenants/tenant-b/purge-protections','synthetic-a','{}')).status,403);
    assert.equal(purgeCalls.length,0);
    assert.equal((await request('POST','/v1/tenants/tenant-a/purge-protections','synthetic-a','{}')).status,200);
    const invalidCompletion=await request('POST','/v1/tenants/tenant-a/purge-protections/purge-a/complete','synthetic-a','{}');
    assert.equal(invalidCompletion.status,400);
    assert.equal(JSON.parse(invalidCompletion.bytes.toString()).code,'PURGE_PROTECTION_REQUEST_INVALID');
    assert.equal(purgeCalls.length,1);
    const completion={schema:'isy.backup.purge-completion/v1',purge_completed_at:'2026-11-28T00:00:00.000Z'};
    assert.equal((await request('POST','/v1/tenants/tenant-a/purge-protections/purge-a/complete','synthetic-a',JSON.stringify(completion))).status,200);
    assert.deepEqual(purgeCalls.map(p=>[p.client,p.tenant,p.operation]),[['app-a','tenant-a',null],['app-a','tenant-a','purge-a']]);
    assert.deepEqual(purgeCalls[1].input,completion);
    assert.equal((await request('GET', '/v1/tenants/tenant-a/packages', 'wrong-token')).status, 401);
    const content = await request('GET', `/v1/tenants/tenant-a/blobs/${hashA}`, 'synthetic-a');
    assert.equal(content.bytes.toString(), 'revision A');
    fs.writeFileSync(path.join(store.root, 'tenants', 'tenant-a', 'blobs', hashA), 'damaged');
    const damaged = await request('GET', '/v1/tenants/tenant-a/packages/same-document-r00', 'synthetic-a');
    assert.equal(damaged.status, 409);
    const error = JSON.parse(damaged.bytes.toString());
    assert.equal(error.code, 'ARCHIVE_INTEGRITY_FAILED');
    assert.match(error.correlation_id, /^[a-f0-9-]+$/u);
    assert.ok(events.some(event => event.code === 'ARCHIVE_COMMIT_PASS'));
    assert.ok(events.some(event => event.code === 'ARCHIVE_TENANT_FORBIDDEN'));
    assert.equal(fs.readdirSync(path.join(store.root, 'audit')).length, events.length);
    const diagnostic = readArchiveStatus(value.state);
    assert.equal(diagnostic.package_count, 2);
    assert.equal(diagnostic.tenant_count, 2);
    assert.equal(diagnostic.integrity, 'FAILED');
    assert.equal(diagnostic.last_error.code, 'ARCHIVE_INTEGRITY_FAILED');
    assert.equal(diagnostic.last_error.correlation_id, error.correlation_id);
    assert.equal(JSON.stringify(diagnostic).includes('tenant-a'), false);
    for (const name of fs.readdirSync(path.join(value.state, 'archive-events'))) {
      const event = fs.readFileSync(path.join(value.state, 'archive-events', name), 'utf8');
      assert.equal(event.includes('tenant-a'), false);
      assert.equal(event.includes('same-document'), false);
      assert.equal(event.includes('synthetic-a'), false);
    }
  } finally { if (server) await server.close(); value.cleanup(); }
});

test('ARCH-09 real tenant recovery serves the Core client, isolates results and expires only quarantine',{
  skip:!process.env.ISY_CAPTURE_TOOL_IMAGE||!process.env.ISY_CORE_CONSUMER_IMAGE,timeout:120000
},async t=>{
  const {spawn}=await import('node:child_process');
  const {jobFixture,resticForFixture}=await import('../helpers/jobs.mjs');
  const {loadServiceConfig,resolveJob}=await import('../../dist/config/jobs.js');
  const {runJobBackup,readJobOverview}=await import('../../dist/operations/jobs.js');
  const {initializeRepository}=await import('../../dist/adapters/targets/restic.js');
  const {ownedSnapshots}=await import('../../dist/archive/recovery.js');
  const {createArchiveRecoveryManager}=await import('../../dist/archive/recoveryManager.js');
  const value=jobFixture(true);let server,manager;let now=new Date();const events=[];
  try{
    const app=path.join(value.root,'application');fs.mkdirSync(app,{mode:0o700});
    value.config.archive.socket=path.join(app,'application.sock');
    value.config.archive.clients=[{id:'app-a',token_file:secret(app,'token','synthetic-client-a'),tenants:['tenant-a']},
      {id:'app-b',token_file:secret(value.root,'token-b','synthetic-client-b'),tenants:['tenant-b']}];
    value.config.archive.recovery={directory:path.join(value.root,'recoveries'),target_id:'offsite',ttl_seconds:60,max_requests:8};
    value.config.tools={restic:await resticForFixture(value)};
    const store=new ArchiveStore(value.archiveRoot);const packages=[];
    for(const tenant of ['tenant-a','tenant-b']){
      const bytes=Buffer.from(tenant+'-revision');const blob=store.putBlob(tenant,bytes);
      packages.push({tenant,blob,receipt:store.commitPackage({schema:'isy.archive.package/v1',tenant_id:tenant,entity_id:'document',package_id:'r00',generation:0,
        predecessor_root:null,metadata:{},objects:[{name:'input',sha256:blob.sha256,bytes:blob.bytes}]})});
    }
    const loaded=loadServiceConfig(value.write()),archive=resolveJob(loaded,'revision-archive');
    await initializeRepository(archive.config.targets[0],archive.config.tools);
    assert.equal((await runJobBackup(loaded,'revision-archive')).receipt.result,'PASS');
    const snapshots=(await ownedSnapshots(archive,archive.config.targets[0])).map(item=>item.id);
    const onEvent=archiveTelemetry(store,value.state);
    manager=createArchiveRecoveryManager({loaded,primary:store,clock:()=>now,onEvent:event=>{events.push(event);onEvent(event);}});
    server=await startArchiveServer({archive:value.config.archive,store,evidenceStore:new EvidenceStore(value.state),recovery:manager,onEvent});
    const request=(route,token='synthetic-client-a')=>new Promise((resolve,reject)=>{
      const req=http.request({socketPath:value.config.archive.socket,path:route,method:'GET',headers:{authorization:'Bearer '+token}},res=>{
        const chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>resolve({status:res.statusCode,bytes:Buffer.concat(chunks)}));});req.on('error',reject);req.end();
    });
    const a=packages[0];const missing=path.join(value.archiveRoot,'tenants','tenant-a','blobs',a.blob.sha256);fs.unlinkSync(missing);
    const core=fs.realpathSync(process.env.ISY_CORE_SOURCE_ROOT);
    const script=`const assert=require('node:assert/strict');const {DocumentArchiveApplicationClient}=require('/app/src/services/documentArchiveApplicationClient');
      (async()=>{const client=new DocumentArchiveApplicationClient({socketPath:'/run/core-archive/application.sock',tokenFile:'/run/core-archive/token',recoverMissing:true});
      const item=await client.readPackage('tenant-a','r00');const bytes=await client.readBlob('tenant-a',item.manifest.objects[0].sha256);
      assert.equal(bytes.toString(),'tenant-a-revision');console.log(JSON.stringify({result:'PASS',recovered_package:item.manifest.package_id}));})().catch(error=>{console.error(error);process.exitCode=1;});`;
    const child=spawn('docker',['run','--pull','never','--rm','--network','none','--user',process.getuid()+':'+process.getgid(),
      '--mount',`type=bind,src=${path.join(core,'backend/src')},dst=/app/src,readonly`,
      '--mount',`type=bind,src=${app},dst=/run/core-archive`,process.env.ISY_CORE_CONSUMER_IMAGE,'node','-e',script],{stdio:['ignore','pipe','pipe']});
    let output='',errors='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>errors+=b);
    const exited=new Promise(resolve=>child.once('exit',resolve));
    let id;
    for(let n=0;n<500;n++){id=fs.readdirSync(value.config.archive.recovery.directory).find(name=>/^[a-f0-9-]{36}$/u.test(name));if(id)break;
      assert.equal(child.exitCode,null,errors);await new Promise(resolve=>setTimeout(resolve,20));}
    assert.ok(id,'Core read must request offsite recovery');
    const pending=await request('/v1/tenants/tenant-a/recoveries/'+id);assert.equal(pending.status,200);assert.ok(['QUEUED','RUNNING','READY'].includes(JSON.parse(pending.bytes).state));
    assert.equal((await request('/v1/tenants/tenant-b/recoveries/'+id,'synthetic-client-b')).status,404);
    assert.equal(await exited,0,errors);assert.deepEqual(JSON.parse(output),{result:'PASS',recovered_package:'r00'});
    const ready=manager.status('tenant-a','app-a',id);assert.equal(ready.state,'READY');
    const recovered=manager.result('tenant-a','app-a',id);
    assert.equal(fs.existsSync(path.join(recovered.root,'tenants','tenant-b')),false,'private restore is restricted to the requested tenant');
    const blob=await request('/v1/tenants/tenant-a/recoveries/'+id+'/blobs/'+a.blob.sha256);assert.equal(blob.status,200);assert.equal(blob.bytes.toString(),'tenant-a-revision');
    assert.equal(fs.existsSync(missing),false,'recovery must not repair the primary archive automatically');
    const overview=readJobOverview(loaded);assert.equal(overview.archive.recovery.ready,1);assert.equal(overview.archive.recovery.needs_primary_repair,true);assert.equal(overview.state,'DEGRADED');
    for(const prohibited of [value.root,'tenant-a',id,'synthetic-client-a'])assert.equal(JSON.stringify(overview).includes(prohibited),false);
    now=new Date(now.getTime()+61000);manager.sweep();
    assert.equal(manager.status('tenant-a','app-a',id).state,'EXPIRED');
    assert.equal(fs.existsSync(path.join(value.config.archive.recovery.directory,id,'data')),false);
    assert.equal((await request('/v1/tenants/tenant-a/recoveries/'+id+'/blobs/'+a.blob.sha256)).status,410);
    assert.equal(store.readBlob('tenant-b',packages[1].blob.sha256).toString(),'tenant-b-revision');assert.equal(fs.existsSync(missing),false);
    assert.deepEqual((await ownedSnapshots(archive,archive.config.targets[0])).map(item=>item.id),snapshots);
    assert.ok(events.some(event=>event.code==='ARCHIVE_RECOVERY_READY'));assert.ok(events.some(event=>event.code==='ARCHIVE_RECOVERY_EXPIRED'));
    await manager.close();
    const file=new URL('../../dist/archive/recoveryManager.js',import.meta.url);const mutant=new URL('../../dist/archive/recovery-owner-mutant-'+Date.now()+'.js',import.meta.url);
    const code=fs.readFileSync(file,'utf8'),guard='!item || item.tenant_id !== tenant || item.client_id !== client';assert.ok(code.includes(guard));
    fs.writeFileSync(mutant,code.replace(guard,'!item'));t.after(()=>fs.unlinkSync(mutant));
    const modified=await import(mutant.href);const changed=modified.createArchiveRecoveryManager({loaded,primary:store,clock:()=>now,onEvent});
    try{assert.throws(()=>assert.throws(()=>changed.status('tenant-b','app-b',id),{code:'ARCHIVE_RECOVERY_NOT_FOUND'}),{code:'ERR_ASSERTION',message:/Missing expected exception/u});}
    finally{await changed.close();}
    t.diagnostic(JSON.stringify({result:'PASS',core_client_recovered:true,tenant_isolation:true,expiry_cleanup:true,primary_unchanged:true,offsite_unchanged:true,ownership_mutant_detected:true}));
  }finally{if(server)await server.close();if(manager)await manager.close();value.cleanup();}
});
