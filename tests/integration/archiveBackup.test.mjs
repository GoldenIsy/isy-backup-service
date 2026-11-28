import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import { spawn } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { ArchiveStore } from '../../dist/archive/store.js';
import { verifyArchiveCapture } from '../../dist/archive/capture.js';
import { loadServiceConfig, resolveJob } from '../../dist/config/jobs.js';
import { initializeRepository, listSnapshots } from '../../dist/adapters/targets/restic.js';
import { EvidenceStore } from '../../dist/evidence/store.js';
import { runRestore } from '../../dist/operations/restore.js';
import { jobFixture } from '../helpers/jobs.mjs';

test('ARCH-06/07 real encrypted repositories restore production and complete archive separately',
  { skip: !process.env.ARCHIVE_TEST_RESTIC, timeout: 120000 }, async () => {
  const value = jobFixture(true);
  let child;
  try {
    value.config.tools = { restic: process.env.ARCHIVE_TEST_RESTIC };
    for (const job of value.config.jobs) job.restore_test = { enabled: true, directory: path.join(value.root, 'automatic-' + job.id), interval_seconds: 86400, target_id: 'offsite' };
    fs.writeFileSync(path.join(value.source, 'current.txt'), 'production-current-marker');
    const archive = new ArchiveStore(value.archiveRoot);
    let predecessor = null;
    for (let revision = 0; revision < 2; revision++) {
      const blob = archive.putBlob('tenant-a', Buffer.from('historical-marker-' + revision));
      predecessor = archive.commitPackage({ schema: 'isy.archive.package/v1', tenant_id: 'tenant-a',
        entity_id: 'document', package_id: 'r0' + revision, generation: revision, predecessor_root: predecessor,
        metadata: { reason: 'Approved revision ' + revision },
        objects: [{ name: 'input', sha256: blob.sha256, bytes: blob.bytes }] }).root;
    }
    const probe = net.createServer();
    await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
    const port = probe.address().port;
    await new Promise(resolve => probe.close(resolve));
    value.config.service = { heartbeat_interval_seconds: 5, run_on_start: true, listen_address: '127.0.0.1', port };
    const file = value.write();
    const loaded = loadServiceConfig(file);
    for (const job of value.config.jobs) {
      const selected = resolveJob(loaded, job.id);
      await initializeRepository(selected.config.targets[0], selected.config.tools);
    }
    let errors = '';
    child = spawn(process.execPath, ['dist/cli/main.js', 'serve', '--config', file], { stdio: ['ignore', 'ignore', 'pipe'] });
    child.stderr.on('data', bytes => { errors += bytes; });
    let proofs;
    for (let attempt = 0; attempt < 1200; attempt++) {
      assert.equal(child.exitCode, null, errors);
      proofs = value.config.jobs.map(job => new EvidenceStore(path.join(value.state, job.id)).latestReceipt(item => item.operation.kind === 'restore-test'));
      if (proofs.every(Boolean)) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.ok(proofs.every(Boolean), errors);
    for (const proof of proofs) { assert.equal(proof.result, 'PASS', proof.operation.code); assert.equal(proof.targets[0].verification, 'RESTORE_TEST'); }
    child.kill('SIGTERM');
    await new Promise(resolve => child.once('exit', resolve));
    assert.equal(child.exitCode, 0, errors);
    const receipts = {};
    const restored = {};
    for (const jobId of ['production-data', 'revision-archive']) {
      const selected = resolveJob(loaded, jobId);
      receipts[jobId] = new EvidenceStore(selected.config.state_directory).latestReceipt(item => item.operation.kind === 'backup');
      assert.equal(receipts[jobId].result, 'PASS', JSON.stringify(receipts[jobId].findings));
      assert.equal(receipts[jobId].targets[0].verification, 'READ_DATA');
      const output = path.join(value.root, 'restore-' + jobId);
      await runRestore(selected.config, selected.config.targets[0], receipts[jobId].targets[0].snapshot_id, output);
      const manifests = find(output, 'manifest.json');
      assert.equal(manifests.length, 1);
      restored[jobId] = path.dirname(manifests[0]);
    }
    const productionFile = path.join(restored['production-data'], 'sources/files/files/current.txt');
    assert.equal(fs.readFileSync(productionFile, 'utf8'), 'production-current-marker');
    assert.equal(find(restored['production-data'], 'archive-capture.json').length, 0);
    const archiveRoot = path.join(restored['revision-archive'], 'sources/archive/files');
    assert.equal(verifyArchiveCapture(archiveRoot).packages.length, 2);
    const recovered = new ArchiveStore(archiveRoot);
    assert.deepEqual(recovered.listPackages('tenant-a').map(item => item.manifest.package_id), ['r00', 'r01']);
    for (const item of recovered.listPackages('tenant-a')) {
      assert.match(recovered.readBlob('tenant-a', item.manifest.objects[0].sha256).toString(), /^historical-marker-/u);
    }
    assert.equal(find(archiveRoot, 'current.txt').length, 0);
    const archiveJob = resolveJob(loaded, 'revision-archive');
    await assert.rejects(listSnapshots({ ...archiveJob.config.targets[0], password_file: value.password }, archiveJob.config.tools),
      { code: 'TARGET_LIST_FAILED' });
    assert.equal(fs.readdirSync(path.join(value.staging, 'revision-archive')).length, 0);
  } finally {
    if (child?.exitCode === null) { child.kill('SIGTERM'); await new Promise(resolve => child.once('exit', resolve)); }
    value.cleanup();
  }
});

test('ARCH-08/10 paired recovery matches roots and archive rotation preserves complete old/new history',{
  skip:!process.env.ARCHIVE_TEST_RESTIC&&!process.env.ISY_CAPTURE_TOOL_IMAGE,timeout:180000
},async t=>{
  const http=await import('node:http');
  const {resticForFixture}=await import('../helpers/jobs.mjs');
  const {secret}=await import('../helpers/fixture.mjs');
  const {runJobBackup,readJobOverview}=await import('../../dist/operations/jobs.js');
  const {runPairedRestore}=await import('../../dist/operations/pairedRestore.js');
  const {runJobRetention,runJobForget}=await import('../../dist/operations/jobRetention.js');
  const {readArchiveProtection}=await import('../../dist/archive/protection.js');
  const {startArchiveServer}=await import('../../dist/archive/server.js');
  const {archiveTelemetry}=await import('../../dist/archive/telemetry.js');
  const {ownedSnapshots}=await import('../../dist/archive/recovery.js');
  const value=jobFixture(true);let server,application;
  try{
    const roots=[];const socket=path.join(value.root,'capture.sock');
    server=http.createServer(async(req,res)=>{
      const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=JSON.parse(Buffer.concat(chunks));
      assert.equal(req.headers.authorization,'Bearer synthetic-capture');
      res.setHeader('content-type','application/json');
      res.end(JSON.stringify(req.url==='/v1/captures/archive-references'
        ?{schema:'isy.archive.requirements/v1',capture_id:body.capture_id,roots}
        :{schema:'isy.backup.capture/v1',capture_id:body.capture_id,state:req.url==='/v1/captures'?'PAUSED':'RESUMED'}));
    });await new Promise(resolve=>server.listen(socket,resolve));
    value.config.jobs[0].consistency={strategy:'quiesced',socket,token_file:secret(value.root,'capture-token','synthetic-capture'),max_pause_seconds:120,archive_references:true};
    value.config.tools={restic:await resticForFixture(value)};
    const loaded=loadServiceConfig(value.write());const prod=resolveJob(loaded,'production-data'),arc=resolveJob(loaded,'revision-archive');
    for(const job of [prod,arc])await initializeRepository(job.config.targets[0],job.config.tools);
    const store=new ArchiveStore(value.archiveRoot);let previous=null;const archiveSnapshots=[],packages=[];
    application=await startArchiveServer({archive:loaded.config.archive,store,evidenceStore:new EvidenceStore(value.state),
      onEvent:archiveTelemetry(store,value.state),protection:(tenant,request)=>readArchiveProtection(loaded,store,tenant,request)});
    const askProtection=selected=>new Promise((resolve,reject)=>{
      const req=http.request({socketPath:value.config.archive.socket,method:'POST',path:'/v1/tenants/tenant-a/protection',
        headers:{authorization:'Bearer synthetic-client-token','content-type':'application/json'}},res=>{
        const chunks=[];res.on('data',bytes=>chunks.push(bytes));res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(Buffer.concat(chunks))}));
      });req.once('error',reject);req.end(JSON.stringify({schema:'isy.archive.protection-request/v1',target_id:'offsite',packages:selected}));
    });
    for(let revision=0;revision<2;revision++){
      const blob=store.putBlob('tenant-a',Buffer.from('historical-marker-'+revision));
      const saved=store.commitPackage({schema:'isy.archive.package/v1',tenant_id:'tenant-a',entity_id:'document',package_id:'r0'+revision,generation:revision,predecessor_root:previous,
        metadata:{},objects:[{name:'source',sha256:blob.sha256,bytes:blob.bytes}]});previous=saved.root;roots.push({tenant_id:'tenant-a',root:saved.root});
      packages.push({package_id:saved.package_id,root:saved.root});
      fs.writeFileSync(path.join(value.source,'current.txt'),'current-'+revision);
      // Production may run before its covering archive point exists.
      const p=await runJobBackup(loaded,'production-data');assert.equal(p.receipt.result,'PASS');
      const a=await runJobBackup(loaded,'revision-archive');assert.equal(a.receipt.result,'PASS');archiveSnapshots.push(a.receipt.targets[0].snapshot_id);
    }
    const blocked=await runJobRetention(loaded,'revision-archive',arc.config.targets[0]);
    assert.equal(blocked.result,'FAIL');assert.equal(blocked.code,'ARCHIVE_RESTORE_PROOF_REQUIRED');
    const unverified=await askProtection(packages);
    assert.equal(unverified.status,400);assert.equal(unverified.body.code,'ARCHIVE_RESTORE_PROOF_REQUIRED');
    assert.ok(readJobOverview(loaded).jobs.find(item=>item.job_id==='revision-archive').finding_codes.includes(blocked.code));
    const before=await ownedSnapshots(prod,prod.config.targets[0]);assert.equal(before.length,2);
    const productionSnapshot=before[0].id;
    // An older archive point lacks r01 and cannot satisfy complete recovery.
    await assert.rejects(runPairedRestore(loaded,{productionTarget:'offsite',productionSnapshot,archiveTarget:'offsite',archiveSnapshot:archiveSnapshots[0],output:path.join(value.root,'wrong-pair')}),{code:'PAIR_ARCHIVE_ROOT_MISSING'});
    const cli=spawn(process.execPath,['dist/cli/main.js','restore-pair','--config',path.join(value.root,'jobs.yml'),
      '--target','offsite','--snapshot',productionSnapshot,'--archive-target','offsite','--output',path.join(value.root,'paired')],{stdio:['ignore','pipe','pipe']});
    let cliOutput='',cliError='';cli.stdout.on('data',bytes=>cliOutput+=bytes);cli.stderr.on('data',bytes=>cliError+=bytes);
    assert.equal(await new Promise(resolve=>cli.once('exit',resolve)),0,cliError+cliOutput);
    const result=JSON.parse(cliOutput);
    assert.equal(result.result,'PASS');assert.equal(result.required_roots,2);assert.equal(result.archive_snapshot,archiveSnapshots[1]);
    assert.equal(fs.readFileSync(path.join(result.production_directory,'sources/files/files/current.txt'),'utf8'),'current-1');
    const recovered=new ArchiveStore(result.archive_directory);assert.deepEqual(recovered.listPackages('tenant-a').map(item=>item.manifest.package_id),['r00','r01']);
    for(const item of recovered.listPackages('tenant-a'))assert.equal(recovered.readBlob('tenant-a',item.manifest.objects[0].sha256).toString(),'historical-marker-'+item.manifest.generation);
    const proof=new EvidenceStore(arc.config.state_directory).latestReceipt(item=>item.operation.kind==='restore-test');assert.equal(proof.result,'PASS');assert.equal(proof.targets[0].snapshot_id,archiveSnapshots[1]);
    const protectedRead=await askProtection(packages);
    assert.equal(protectedRead.status,200,JSON.stringify(protectedRead));
    assert.deepEqual(protectedRead.body,{schema:'isy.archive.protection/v1',tenant_id:'tenant-a',target_id:'offsite',target_type:'filesystem',
      config_sha256:loaded.sha256,snapshot_id:archiveSnapshots[1],archive_root:protectedRead.body.archive_root,
      restore_operation_id:proof.operation.operation_id,verified_at:proof.targets[0].verified_at,
      packages_sha256:(await import('../../dist/domain/identity.js')).sha256((await import('../../dist/config/load.js')).canonicalJson(packages))});
    assert.match(protectedRead.body.archive_root,/^[a-f0-9]{64}$/u);
    const uncovered=await askProtection([{package_id:'not-preserved',root:'f'.repeat(64)}]);
    assert.equal(uncovered.status,400);assert.equal(uncovered.body.code,'PAIR_ARCHIVE_ROOT_MISSING');
    await assert.rejects(runJobForget(loaded,'revision-archive',arc.config.targets[0],archiveSnapshots[1]),{code:'ARCHIVE_RECOVERY_POINT_REQUIRED'});
    const rotated=await runJobRetention(loaded,'revision-archive',arc.config.targets[0]);assert.equal(rotated.result,'PASS',rotated.code);
    const remaining=await ownedSnapshots(arc,arc.config.targets[0]);assert.deepEqual(remaining.map(item=>item.id),[archiveSnapshots[1]]);
    assert.deepEqual((await ownedSnapshots(prod,prod.config.targets[0])).map(item=>item.id),before.map(item=>item.id));
    assert.deepEqual(store.listPackages('tenant-a').map(item=>item.manifest.package_id),['r00','r01']);
    // Recover using only repositories again after rotation, without local archive.
    fs.renameSync(value.archiveRoot,value.archiveRoot+'.lost');
    await assert.rejects(readArchiveProtection(loaded,store,'tenant-a',{schema:'isy.archive.protection-request/v1',target_id:'offsite',packages}),
      {code:'ARCHIVE_PACKAGE_UNAVAILABLE'},'Temporary recovery cannot substitute for a missing permanent local package');
    new EvidenceStore(arc.config.state_directory).recordCommandOperation({operationId:(await import('node:crypto')).randomUUID(),
      kind:'restore-test',commandId:null,trigger:'local-manual',state:'FAIL',code:'ARCHIVE_RESTORE_CHECK_FAILED',
      startedAt:new Date().toISOString(),completedAt:new Date().toISOString(),configSha256:loaded.sha256,image:proof.image,
      targets:[{id:'offsite',provider_class:'filesystem',required:true,result:'FAIL',snapshot_id:archiveSnapshots[1],
        verification:'NONE',verified_at:null,code:'ARCHIVE_RESTORE_CHECK_FAILED'}]});
    await assert.rejects(readArchiveProtection(loaded,store,'tenant-a',{schema:'isy.archive.protection-request/v1',target_id:'offsite',packages}),
      {code:'ARCHIVE_RESTORE_PROOF_REQUIRED'},'The latest failed verification supersedes an older PASS for that exact point');
    const cold=await runPairedRestore(loaded,{productionTarget:'offsite',productionSnapshot,archiveTarget:'offsite',output:path.join(value.root,'cold-pair')});
    assert.equal(new ArchiveStore(cold.archive_directory).listPackages('tenant-a').length,2);
    assert.equal(readJobOverview(loaded).jobs.find(item=>item.job_id==='revision-archive').finding_codes.length,0);
    // The same normal protection assertion must reject a code mutant that
    // actually forgets the last covering point in this disposable repository.
    const moduleFile=new URL('../../dist/operations/jobRetention.js',import.meta.url);
    const mutant=new URL('../../dist/operations/job-retention-mutant-'+Date.now()+'.js',import.meta.url);
    const code=fs.readFileSync(moduleFile,'utf8'),guard='if (protectedIds.has(snapshotId))';assert.ok(code.includes(guard));
    fs.writeFileSync(mutant,code.replace(guard,'if (false && protectedIds.has(snapshotId))'));
    t.after(()=>fs.unlinkSync(mutant));const modified=await import(mutant.href);
    await assert.rejects(async()=>assert.rejects(modified.runJobForget(loaded,'revision-archive',arc.config.targets[0],archiveSnapshots[1]),
      {code:'ARCHIVE_RECOVERY_POINT_REQUIRED'}),{code:'ERR_ASSERTION',message:/Missing expected rejection/u});
    assert.equal((await ownedSnapshots(arc,arc.config.targets[0])).length,0,'the mutant actually deleted the protected fixture snapshot');
    await assert.rejects(readArchiveProtection(loaded,store,'tenant-a',{schema:'isy.archive.protection-request/v1',target_id:'offsite',packages}),
      {code:'ARCHIVE_RESTORE_PROOF_REQUIRED'},'An old restore receipt cannot cover a snapshot that is gone');
    t.diagnostic(JSON.stringify({result:'PASS',production_points_unchanged:2,archive_points_after_rotation:1,required_roots:2,restored_generations:2,primary_archive_lost:true,forget_guard_mutant_detected:true}));
  }finally{if(application)await application.close();if(server)await new Promise(resolve=>server.close(resolve));value.cleanup();}
});
