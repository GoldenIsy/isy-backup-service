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

async function tenantRecoveryBoundary(fields,bytes=Buffer.from('exact hidden recovery version'),datasets=[]) {
  const {sha256}=await import('../../dist/domain/identity.js'),{canonicalJson}=await import('../../dist/config/load.js');
  const {captureTenantRecoveryFiles}=await import('../../dist/runtime/tenantRecoveryCapture.js');
  const inventory={schema:'isyreport.tenant-recovery-inventory/v1',...fields,catalog_sha256:'c'.repeat(64),object_store_sha256:'f'.repeat(64),datasets,
    objects:[{bucket:'attachments',object_key:'tenant/'+fields.tenant_id+'/original.bin',version_id:'hidden-source-version',
      is_delete_marker:false,is_latest:true,size:bytes.length,sha256:sha256(bytes),owner_class:'rxdb.attachments'}]};
  const coverage={...fields,inventory_sha256:sha256(canonicalJson(inventory))};
  const boundary={enter:async()=>{},release:async()=>{},
    captureRecovery:async staging=>captureTenantRecoveryFiles(staging,[{coverage,inventory}],async()=>{
      const {Readable}=await import('node:stream');return Readable.from(bytes);
    }),
    evidence:()=>({strategy:'quiesced',state:'RESUMED',capture_id:'fixture-capture',tenant_purge_requirements:[coverage],
      tenant_purge_recovery_schema:'isy.backup.tenant-recovery-capture/v2'})};
  return {coverage,boundary};
}

test('tenant purge recovery verifies native restored SQL and original version bytes after live removal',
  {skip:!process.env.ISY_CAPTURE_TOOL_IMAGE,timeout:180000},async t=>{
  const {execFile}=await import('node:child_process'),{promisify}=await import('node:util'),{randomUUID}=await import('node:crypto');
  const run=promisify(execFile),{resticForFixture}=await import('../helpers/jobs.mjs'),{executable,secret}=await import('../helpers/fixture.mjs');
  const {runBackup}=await import('../../dist/operations/backup.js'),{runRestoreTest}=await import('../../dist/operations/restoreTest.js');
  const {reservePurgeProtection,ensurePurgeProtection}=await import('../../dist/operations/purgeProtection.js'),{ownedSnapshots}=await import('../../dist/archive/recovery.js');
  const value=jobFixture(false),container='isy-gc-recovery-'+randomUUID();let started=false;
  try{
    await run('docker',['run','--pull','never','--rm','--detach','--name',container,'--network','none',
      '--tmpfs','/var/lib/postgresql/data','--env','POSTGRES_HOST_AUTH_METHOD=trust',
      '--mount','type=bind,src='+value.root+',dst='+value.root,'postgres:16']);started=true;
    let ready=false;
    for(let n=0;n<60;n++){try{await run('docker',['exec',container,'pg_isready','--host','127.0.0.1','-U','postgres']);ready=true;break;}
      catch{await new Promise(resolve=>setTimeout(resolve,500));}}
    assert.equal(ready,true,'native disposable PostgreSQL must be ready');
    const sql=async(database,command)=>(await run('docker',['exec',container,'psql','--host','127.0.0.1','-U','postgres','-d',database,
      '--no-align','--tuples-only','--quiet','--set','ON_ERROR_STOP=1','--command',command])).stdout.trim();
    await sql('postgres','CREATE DATABASE gc_source');
    const tenant='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
    await sql('gc_source',`CREATE TABLE public.tenant(id uuid PRIMARY KEY,_deleted boolean,configuration jsonb);
      CREATE TABLE public.document(id uuid PRIMARY KEY,tenant_id uuid NOT NULL REFERENCES public.tenant(id),body text);
      INSERT INTO public.tenant VALUES('${tenant}',true,'{"program":"preserved definition"}'),('${other}',false,'{"program":"survivor"}');
      INSERT INTO public.document VALUES('33333333-3333-4333-8333-333333333333','${tenant}','original relational body'),
        ('44444444-4444-4444-8444-444444444444','${other}','surviving relational body')`);
    const datasets=[];
    for(const name of ['tenant','document']){
      const observed=JSON.parse(await sql('gc_source',`SELECT json_build_object('rows',count(*),'sha256',
        encode(sha256(COALESCE(string_agg(fingerprint,''::bytea ORDER BY fingerprint),''::bytea)),'hex'))
        FROM (SELECT sha256(convert_to(to_jsonb(d)::text,'UTF8')) AS fingerprint FROM public.${name} d
          WHERE ${name==='tenant'?'id':'tenant_id'}='${tenant}') source`));
      datasets.push({dataset:'public.'+name,rows:observed.rows,bytes:0,sha256:observed.sha256,owner_class:'portable'});
    }
    const {coverage,boundary}=await tenantRecoveryBoundary({tenant_id:tenant,deletion_id:'delete-native',
      source_incarnation:'55555555-5555-4555-8555-555555555555'},Buffer.from('original file before purge'),datasets);
    const tools={restic:await resticForFixture(value)};
    for(const binary of ['psql','pg_dump','pg_restore'])tools[binary]=executable(value.root,'native-'+binary,
      `#!/usr/bin/env node\nconst cp=require('node:child_process');const args=['exec','--user',${JSON.stringify(process.getuid()+':'+process.getgid())},${JSON.stringify(container)},${JSON.stringify(binary)},...process.argv.slice(2)];const r=cp.spawnSync('docker',args,{stdio:'inherit',env:process.env});process.exit(r.status??1);\n`);
    const password=secret(value.root,'postgres.pgpass','127.0.0.1:5432:*:postgres:synthetic');
    value.config.tools=tools;
    value.config.jobs[0].sources=[{id:'postgres',type:'postgres',required:true,host:'127.0.0.1',port:5432,
      database:'gc_source',username:'postgres',password_file:password}];
    value.config.jobs[0].restore_test={enabled:true,target_id:'offsite',interval_seconds:86400,directory:path.join(value.root,'restored'),
      postgres_verifier:{host:'127.0.0.1',port:5432,username:'postgres',password_file:password,maintenance_database:'postgres',database_prefix:'gcverify'}};
    const loaded=loadServiceConfig(value.write()),job=resolveJob(loaded,'production-data'),target=job.config.targets[0];
    const ensure={schema:'isy.backup.purge-ensure/v1',operation_id:'native-source-purge',target_id:target.id,coverage};
    let wakes=0;
    assert.equal((await ensurePurgeProtection(loaded,'app',tenant,ensure,()=>wakes++)).schema,'isy.backup.purge-waiting/v1');
    assert.equal(wakes,0,'a local filesystem target cannot request destructive tenant admission');
    await initializeRepository(target,tools);assert.equal((await runBackup(job,new Date(),'local-manual',undefined,boundary)).result,'PASS');
    await sql('gc_source',`DELETE FROM public.document WHERE tenant_id='${tenant}'; DELETE FROM public.tenant WHERE id='${tenant}'`);
    assert.equal(await sql('gc_source',`SELECT count(*) FROM public.document WHERE tenant_id='${tenant}'`),'0');
    const restore=await runRestoreTest(job);assert.equal(restore.result,'PASS',JSON.stringify(restore));
    assert.deepEqual(restore.targets[0].tenant_recovery,[{coverage,objects_verified:true,sql_verified:true}]);
    const point=(await ownedSnapshots(job,target))[0];
    const protection=await reservePurgeProtection(loaded,'app',tenant,{schema:'isy.backup.purge-protection-request/v1',
      operation_id:'native-source-purge',target_id:target.id,snapshot_id:point.id,coverage});
    assert.equal(protection.sql_verified,true);assert.equal(protection.object_versions_verified,true);
    assert.equal((await ensurePurgeProtection(loaded,'app',tenant,ensure,()=>wakes++)).reason,'INDEPENDENT_BACKUP_TARGET_REQUIRED');
    assert.equal(wakes,0);
    assert.equal(await sql('gc_source',`SELECT body FROM public.document WHERE tenant_id='${other}'`),'surviving relational body');
    // A point claiming the same inventory with the tenant's SQL missing must
    // fail independent verification and cannot receive a deletion permit.
    assert.equal((await runBackup(job,new Date(),'local-manual',undefined,boundary)).result,'PASS');
    const incomplete=await runRestoreTest(job);assert.equal(incomplete.result,'FAIL');
    assert.equal(incomplete.targets[0].code,'TENANT_RECOVERY_SQL_MISMATCH');
    const wrongPoint=(await ownedSnapshots(job,target)).find(p=>p.id!==point.id);
    await assert.rejects(reservePurgeProtection(loaded,'app',tenant,{schema:'isy.backup.purge-protection-request/v1',
      operation_id:'incomplete-source-purge',target_id:target.id,snapshot_id:wrongPoint.id,coverage}),{code:'PURGE_RESTORE_PROOF_REQUIRED'});
    assert.equal(await sql('postgres',"SELECT count(*) FROM pg_database WHERE datname LIKE 'gcverify_%'"),'0','isolated verifier databases must be cleaned');
    t.diagnostic('PASS native PostgreSQL relationships/configuration and original object bytes restored with source tenant absent; surviving tenant unchanged');
  }finally{
    if(started)await run('docker',['rm','--force',container]);value.cleanup();
  }
});

test('tenant purge protection survives restart, rotation and explicit forget until completion plus 30 days',
  {skip:!process.env.ARCHIVE_TEST_RESTIC&&!process.env.ISY_CAPTURE_TOOL_IMAGE,timeout:180000},async t=>{
  const {resticForFixture}=await import('../helpers/jobs.mjs');
  const {runBackup}=await import('../../dist/operations/backup.js');
  const {ownedSnapshots}=await import('../../dist/archive/recovery.js');
  const {reservePurgeProtection,completePurgeProtection,protectedPurgeSnapshots,cancelPurgeProtection}=await import('../../dist/operations/purgeProtection.js');
  const {runJobForget,runJobRetention}=await import('../../dist/operations/jobRetention.js');
  const value=jobFixture(false);
  try{
    value.config.tools={restic:await resticForFixture(value)};
    value.config.jobs[0].targets[0].retention={keep_daily:1};
    const loaded=loadServiceConfig(value.write()),job=resolveJob(loaded,'production-data'),target=job.config.targets[0];
    await initializeRepository(target,job.config.tools);
    const {coverage,boundary}=await tenantRecoveryBoundary({tenant_id:'tenant-a',deletion_id:'deletion-a',source_incarnation:'source-a'});
    fs.writeFileSync(path.join(value.source,'current.txt'),'independently recoverable');
    const backup=await runBackup(job,new Date('2026-10-01T00:00:00Z'),'local-manual',undefined,boundary);
    assert.equal(backup.result,'PASS');
    const point=(await ownedSnapshots(job,target))[0];
    const request={schema:'isy.backup.purge-protection-request/v1',operation_id:'purge-a',target_id:target.id,snapshot_id:point.id,coverage};
    await assert.rejects(reservePurgeProtection(loaded,'app','tenant-a',request),{code:'PURGE_RESTORE_PROOF_REQUIRED'});
    // The existing restore-test port verifies encrypted file bytes in a fresh
    // directory; no tenant live data is consulted by the protection owner.
    const {runRestoreTest}=await import('../../dist/operations/restoreTest.js');
    value.config.jobs[0].restore_test={enabled:true,target_id:target.id,interval_seconds:86400,directory:path.join(value.root,'restore-tests')};
    const configured=loadServiceConfig(value.write()),selected=resolveJob(configured,'production-data');
    fs.unlinkSync(path.join(value.source,'current.txt'));
    // runRestoreTest selects the latest actual backup receipt independent of
    // config identity, then records its verified result for the new config.
    assert.equal((await runRestoreTest(selected)).result,'PASS');
    const reservedAt=new Date();
    const protectedPoint=await reservePurgeProtection(configured,'app','tenant-a',request,reservedAt);
    await reservePurgeProtection(configured,'app','tenant-a',{...request,operation_id:'replace-a'},reservedAt);
    await reservePurgeProtection(configured,'app','tenant-a',{...request,operation_id:'cancel-a'},reservedAt);
    assert.throws(()=>cancelPurgeProtection(configured,'other-app','tenant-a','cancel-a',{
      schema:'isy.backup.purge-cancel/v1',coverage}),{code:'PURGE_PROTECTION_CONFLICT'});
    const cancelled=cancelPurgeProtection(configured,'app','tenant-a','cancel-a',{schema:'isy.backup.purge-cancel/v1',coverage});
    assert.equal(cancelled.schema,'isy.backup.purge-cancelled/v1');
    await assert.rejects(reservePurgeProtection(configured,'app','tenant-a',{...request,operation_id:'cancel-a'}),{code:'PURGE_OPERATION_CANCELLED'});
    assert.equal(protectedPoint.recoverable_until,null);
    assert.deepEqual(await reservePurgeProtection(configured,'app','tenant-a',request),protectedPoint,'lost reservation ACK replays the durable response');
    assert.ok(protectedPurgeSnapshots(selected,target,new Date(reservedAt.getTime()+90*86400000)).has(point.id),'unfinished work has no lease expiry');
    await assert.rejects(runJobForget(configured,'production-data',target,point.id),{code:'PURGE_RECOVERY_POINT_REQUIRED'});
    await assert.rejects(runJobForget(configured,'production-data',target,point.id.slice(0,8)),{code:'PURGE_RECOVERY_POINT_REQUIRED'});
    fs.writeFileSync(path.join(value.source,'current.txt'),'newer snapshot after the purge recovery point');
    assert.equal((await runBackup(selected,new Date(),'local-manual',undefined,boundary)).result,'PASS');
    assert.equal((await runRestoreTest(selected)).result,'PASS');
    const replacement=(await ownedSnapshots(selected,target)).find(p=>p.id!==point.id);
    const replaced=await reservePurgeProtection(configured,'app','tenant-a',{...request,schema:'isy.backup.purge-replace/v1',
      operation_id:'replace-a',expected_snapshot_id:point.id,snapshot_id:replacement.id});
    assert.equal(replaced.snapshot_id,replacement.id);
    assert.ok(protectedPurgeSnapshots(selected,target).has(point.id),'replacement retains the old proof through acknowledgement and the recovery deadline');
    assert.ok(protectedPurgeSnapshots(selected,target).has(replacement.id));
    const {retentionCandidates}=await import('../../dist/adapters/targets/restic.js');
    const removing=await retentionCandidates(target,selected.config.tools,{keep_daily:1});
    assert.ok(removing.includes(point.id),'fixture must make the protected point a real rotation candidate');
    const wrong={...request,coverage:{...coverage,inventory_sha256:'b'.repeat(64)}};
    await assert.rejects(reservePurgeProtection(configured,'app','tenant-a',wrong),{code:'PURGE_PROTECTION_CONFLICT'});
    await assert.rejects(reservePurgeProtection(configured,'app','tenant-b',request),{code:'PURGE_PROTECTION_TENANT_MISMATCH'});
    assert.throws(()=>completePurgeProtection(configured,'other-app','tenant-a','purge-a',{schema:'isy.backup.purge-completion/v1',purge_completed_at:new Date().toISOString()}),{code:'PURGE_PROTECTION_NOT_FOUND'});
    const completionTime=new Date(),completion={schema:'isy.backup.purge-completion/v1',purge_completed_at:completionTime.toISOString()};
    const completed=completePurgeProtection(configured,'app','tenant-a','purge-a',completion,completionTime);
    assert.equal(Date.parse(completed.recoverable_until)-completionTime.getTime(),30*86400000);
    assert.deepEqual(completePurgeProtection(configured,'app','tenant-a','purge-a',completion),completed);
    const second=await reservePurgeProtection(configured,'app','tenant-a',{...request,operation_id:'purge-second'},reservedAt);
    assert.equal(second.snapshot_id,point.id);
    assert.ok(protectedPurgeSnapshots(selected,target,new Date(Date.parse(completed.recoverable_until)+1)).has(point.id),'another unfinished operation retains the shared point');
    completePurgeProtection(configured,'app','tenant-a','purge-second',completion,completionTime);
    completePurgeProtection(configured,'app','tenant-a','replace-a',completion,completionTime);
    assert.ok(protectedPurgeSnapshots(selected,target,new Date(Date.parse(completed.recoverable_until)-1)).has(point.id));
    assert.equal(protectedPurgeSnapshots(selected,target,new Date(completed.recoverable_until)).size,0,'the boundary releases to ordinary retention');
    // Scheduled rotation uses the same provider-owned guard as explicit forget.
    assert.equal((await runJobRetention(configured,'production-data',target)).result,'PASS');
    assert.ok((await ownedSnapshots(selected,target)).some(p=>p.id===point.id));
    const ledger=path.join(selected.config.state_directory,'purge-protections.json'),savedLedger=fs.readFileSync(ledger);
    try{
      fs.writeFileSync(ledger,'{"schema":"broken"}');
      await assert.rejects(runJobForget(configured,'production-data',target,point.id),{code:'PURGE_PROTECTION_STATE_INVALID'});
      const held=await runJobRetention(configured,'production-data',target);
      assert.equal(held.result,'FAIL');assert.equal(held.code,'PURGE_PROTECTION_STATE_INVALID');
      assert.ok((await ownedSnapshots(selected,target)).some(p=>p.id===point.id));
    }finally{fs.writeFileSync(ledger,savedLedger);}
    t.diagnostic(JSON.stringify({result:'PASS',snapshot:point.id,unfinished_hold:'durable',post_completion_days:30}));
  }finally{value.cleanup();}
});

function find(root, name) {
  const result = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const file = path.join(root, entry.name);
    if (entry.isDirectory()) result.push(...find(file, name));
    else if (entry.name === name) result.push(file);
  }
  return result;
}

test('tenant purge pins the exact archive dependency after a newer covering archive is verified',
  {skip:!process.env.ARCHIVE_TEST_RESTIC&&!process.env.ISY_CAPTURE_TOOL_IMAGE,timeout:240000},async t=>{
  const {resticForFixture}=await import('../helpers/jobs.mjs');
  const {runJobBackup}=await import('../../dist/operations/jobs.js');
  const {runBackup}=await import('../../dist/operations/backup.js');
  const {runRestoreTest}=await import('../../dist/operations/restoreTest.js');
  const {ownedSnapshots}=await import('../../dist/archive/recovery.js');
  const {reservePurgeProtection,protectedPurgeDependencies}=await import('../../dist/operations/purgeProtection.js');
  const {runJobRetention,runJobForget,readProtectedArchiveSnapshot}=await import('../../dist/operations/jobRetention.js');
  const value=jobFixture(true);
  try{
    value.config.tools={restic:await resticForFixture(value)};
    for(const job of value.config.jobs){
      job.targets[0].retention={keep_daily:1};
      job.restore_test={enabled:true,target_id:'offsite',interval_seconds:86400,directory:path.join(value.root,'restore-'+job.id)};
    }
    const store=new ArchiveStore(value.archiveRoot),bytes=Buffer.from('permanent tenant source'),blob=store.putBlob('tenant-a',bytes);
    const root=store.commitPackage({schema:'isy.archive.package/v1',tenant_id:'tenant-a',package_id:'r00',entity_id:'document',
      generation:0,predecessor_root:null,metadata:{reason:'qualified source'},objects:[{name:'original',sha256:blob.sha256,bytes:bytes.length}]}).root;
    const loaded=loadServiceConfig(value.write()),prod=resolveJob(loaded,'production-data'),arc=resolveJob(loaded,'revision-archive');
    for(const job of [prod,arc])await initializeRepository(job.config.targets[0],job.config.tools);
    assert.equal((await runJobBackup(loaded,'revision-archive')).receipt.result,'PASS');
    assert.equal((await runRestoreTest(arc)).result,'PASS');
    const firstArchive=(await ownedSnapshots(arc,arc.config.targets[0]))[0].id;
    const {coverage,boundary}=await tenantRecoveryBoundary({tenant_id:'tenant-a',deletion_id:'delete-with-archive',source_incarnation:'source-a'});
    const evidence=boundary.evidence;boundary.evidence=()=>({...evidence(),archive_requirements:{schema:'isy.archive.requirements/v1',roots:[{tenant_id:'tenant-a',root}]}});
    fs.writeFileSync(path.join(value.source,'current.txt'),'tenant current body');
    assert.equal((await runBackup(prod,new Date(),'local-manual',undefined,boundary)).result,'PASS');
    assert.equal((await runRestoreTest(prod)).result,'PASS');
    const point=(await ownedSnapshots(prod,prod.config.targets[0]))[0];
    const protection=await reservePurgeProtection(loaded,'app','tenant-a',{schema:'isy.backup.purge-protection-request/v1',
      operation_id:'purge-with-archive',target_id:'offsite',snapshot_id:point.id,coverage});
    assert.equal(protection.dependencies[0].snapshot_id,firstArchive);
    assert.equal((await runJobBackup(loaded,'revision-archive')).receipt.result,'PASS');
    assert.equal((await runRestoreTest(arc)).result,'PASS');
    const current=(await readProtectedArchiveSnapshot(loaded,arc.config.targets[0])).snapshot.id;
    assert.notEqual(current,firstArchive,'the native archive owner now prefers a newer verified covering point');
    assert.ok(protectedPurgeDependencies(loaded,arc.config.targets[0],new Date(Date.now()+90*86400000)).has(firstArchive));
    await assert.rejects(runJobForget(loaded,'revision-archive',arc.config.targets[0],firstArchive),{code:'ARCHIVE_RECOVERY_POINT_REQUIRED'});
    assert.equal((await runJobRetention(loaded,'revision-archive',arc.config.targets[0])).result,'PASS');
    assert.ok((await ownedSnapshots(arc,arc.config.targets[0])).some(p=>p.id===firstArchive));
    t.diagnostic(JSON.stringify({result:'PASS',old_archive_dependency_retained:true,new_covering_archive_verified:true}));
  }finally{value.cleanup();}
});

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
