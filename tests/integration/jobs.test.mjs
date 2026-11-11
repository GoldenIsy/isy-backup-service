import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import test from 'node:test';
import { loadServiceConfig } from '../../dist/config/jobs.js';
import { runJobBackup, readJobOverview } from '../../dist/operations/jobs.js';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { jobFixture } from '../helpers/jobs.mjs';
import { fakeRestic } from '../helpers/fixture.mjs';

test('ARCH-01 one service schedules both jobs and exposes job-bound status and commands', async () => {
  const value = jobFixture(true);
  let child;
  try {
    fs.mkdirSync(value.archiveRoot);
    fs.writeFileSync(path.join(value.source, 'current.txt'), 'current');
    fs.writeFileSync(path.join(value.archiveRoot, 'old.txt'), 'old');
    value.config.tools = { restic: fakeRestic(value) };
    const slowMarker = path.join(value.root, 'slow-backup');
    const startedMarker = path.join(value.root, 'provider-started');
    const provider = value.config.tools.restic;
    fs.writeFileSync(provider, fs.readFileSync(provider, 'utf8').replace("if (operation === 'backup') process.stdout.write",
      `if (operation === 'backup' && require('node:fs').existsSync(${JSON.stringify(slowMarker)})) {
        require('node:fs').writeFileSync(${JSON.stringify(startedMarker)}, 'started'); setInterval(() => {}, 1000);
      }
      if (operation === 'backup') process.stdout.write`));

    const portProbe = net.createServer();
    await new Promise(resolve => portProbe.listen(0, '127.0.0.1', resolve));
    const port = portProbe.address().port;
    await new Promise(resolve => portProbe.close(resolve));
    value.config.service = { heartbeat_interval_seconds: 5, run_on_start: true, listen_address: '127.0.0.1', port };
    value.config.control = { enabled: true, socket: path.join(value.root, 'control.sock'),
      owner_uid: process.getuid(), group_gid: process.getgid(), mode: '0660', max_receipt_page_size: 25,
      installation_id: '11111111-1111-4111-8111-111111111111', allowed_commands: ['backup', 'repository-check', 'read-data-check', 'restore-test', 'cancel'] };
    const file = value.write();
    let errors = '';
    child = spawn(process.execPath, ['dist/cli/main.js', 'serve', '--config', file], { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stderr.on('data', data => { errors += data; });
    const heartbeatFile = path.join(value.state, 'jobs-heartbeat.json');
    let heartbeat;
    for (let attempt = 0; attempt < 200; attempt++) {
      if (fs.existsSync(heartbeatFile)) {
        heartbeat = JSON.parse(fs.readFileSync(heartbeatFile, 'utf8'));
        if (heartbeat.state === 'READY' && heartbeat.jobs.every(job => job.last_success_at)) break;
      }
      assert.equal(child.exitCode, null, errors);
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert.equal(heartbeat?.state, 'READY', errors);
    assert.equal(heartbeat.scheduler_responsive, true);
    assert.equal(heartbeat.archive.integrity, 'VERIFIED');
    const request = (route, body) => new Promise((resolve, reject) => {
      const req = http.request({ socketPath: value.config.control.socket, path: route, method: body ? 'POST' : 'GET',
        headers: body ? { 'content-type': 'application/json' } : {} }, response => {
        const chunks = []; response.on('data', chunk => chunks.push(chunk));
        response.on('end', () => resolve({ status: response.statusCode, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
      });
      req.on('error', reject); req.end(body ? JSON.stringify(body) : undefined);
    });
    const status = await request('/v2/observations/current');
    assert.equal(status.status, 200);
    assert.equal(status.body.schema, 'isy.backup.observation/v2');
    const ajv = new Ajv2020({ strict: true });
    ajv.addFormat('date-time', value => value.endsWith('Z') && Number.isFinite(Date.parse(value)));
    ajv.addSchema(JSON.parse(fs.readFileSync('schemas/control/v1/protocol.schema.json', 'utf8')));
    const protocol = JSON.parse(fs.readFileSync('schemas/control/v2/protocol.schema.json', 'utf8'));
    ajv.addSchema(protocol);
    const observationValid = ajv.getSchema(protocol.$id + '#/$defs/observation');
    assert.equal(observationValid(status.body), true, JSON.stringify(observationValid.errors));
    assert.equal(status.body.installation_id, value.config.control.installation_id);
    assert.deepEqual(status.body.capabilities, ['backup.jobs.read.v2', 'backup.jobs.run.v2', 'backup.jobs.check.v2', 'backup.jobs.restore-test.v2', 'backup.jobs.cancel.v2']);
    assert.deepEqual(status.body.jobs.map(job => job.result), ['PASS', 'PASS']);
    assert.equal(JSON.stringify(status.body).includes(value.root), false);
    assert.equal((await request('/v1/observations/current')).status, 404);
    const command = { schema: 'isy.backup.command/v2', job_id: 'revision-archive', command_id: crypto.randomUUID(),
      idempotency_key: crypto.randomUUID(), installation_id: value.config.control.installation_id,
      command_digest: 'sha256:' + 'a'.repeat(64), action: 'backup', payload: {},
      expected_config_sha256: loadServiceConfig(file).sha256, required_capability: 'backup.jobs.run.v2',
      issued_at: new Date().toISOString(), expires_at: new Date(Date.now() + 60000).toISOString() };
    const result = await request('/v2/commands/backup', command);
    assert.equal(result.body.state, 'SUCCEEDED', JSON.stringify(result.body));
    assert.equal(result.body.job_id, 'revision-archive');
    assert.deepEqual((await request('/v2/commands/backup', command)).body, result.body);
    const history = await request('/v2/jobs/revision-archive/receipts');
    assert.equal(history.body.schema, 'isy.backup.job-receipt-page/v2');
    assert.equal(history.body.receipts.length, 2);
    const pageValid = ajv.getSchema(protocol.$id + '#/$defs/receiptPage');
    assert.equal(pageValid(history.body), true, JSON.stringify(pageValid.errors));


    for (const [action, jobId] of [['repository-check', 'revision-archive'], ['read-data-check', 'production-data']]) {
      const checkCommand = { ...command, action, job_id: jobId, command_id: crypto.randomUUID(), idempotency_key: crypto.randomUUID(),
        required_capability: 'backup.jobs.check.v2', payload: action === 'repository-check' ? { target_id: null } : { target_id: 'offsite', policy: 'full' } };
      const checked = await request(`/v2/commands/${action}`, checkCommand);
      assert.equal(checked.body.state, 'SUCCEEDED');
      const checkHistory = await request(`/v2/jobs/${jobId}/receipts`);
      const proof = checkHistory.body.receipts.find(receipt => receipt.operation.command_id === checkCommand.command_id);
      assert.equal(proof.operation.kind, action); assert.equal(proof.result, 'PASS');
      assert.equal(proof.targets[0].id, 'offsite');
      assert.equal(proof.targets[0].verification, action === 'read-data-check' ? 'READ_DATA' : 'METADATA');
      assert.equal(checked.body.receipt_cursor, proof.cursor);
    }
    assert.ok(fs.readFileSync(path.join(value.root, 'check-arguments'), 'utf8').includes('--read-data'));
    fs.writeFileSync(slowMarker, 'run until cancelled');
    const active = { ...command, command_id: crypto.randomUUID(), idempotency_key: crypto.randomUUID(), job_id: 'production-data' };
    const running = request('/v2/commands/backup', active);
    for (let attempt = 0; attempt < 100 && !fs.existsSync(startedMarker); attempt++) await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(fs.existsSync(startedMarker), true, 'the selected production job must actually start');
    const cancelled = await request('/v2/commands/cancel', { ...active, command_id: crypto.randomUUID(),
      idempotency_key: crypto.randomUUID(), action: 'cancel', payload: { operation_id: active.command_id }, required_capability: 'backup.jobs.cancel.v2' });
    assert.equal(cancelled.body.code, 'CANCELLATION_REQUESTED');
    let cancellationTimer;
    const stopped = await Promise.race([running, new Promise((_, reject) => {
      cancellationTimer = setTimeout(() => reject(new Error('cancelled provider did not stop')), 3000);
    })]).finally(() => clearTimeout(cancellationTimer));
    assert.equal(stopped.body.state, 'CANCELLED');
    assert.equal(stopped.body.code, 'COMMAND_CANCELLED');
    assert.equal(stopped.body.job_id, 'production-data');
    const productionHistory = await request('/v2/jobs/production-data/receipts');
    assert.ok(productionHistory.body.receipts.some(receipt => receipt.operation.command_id === active.command_id && receipt.result === 'CANCELLED'));
    assert.equal((await request('/v2/jobs/revision-archive/receipts')).body.receipts.length, 3);
    const health = spawnSync(process.execPath, ['dist/cli/main.js', 'status', '--healthcheck', '--config', file], { encoding: 'utf8' });
    assert.equal(health.status, 0, health.stdout);
    child.kill('SIGTERM');
    await new Promise(resolve => child.once('exit', resolve));
    assert.equal(child.exitCode, 0, errors);
    assert.equal(fs.existsSync(value.config.control.socket), false);
  } finally {
    if (child?.exitCode === null) { child.kill('SIGTERM'); await new Promise(resolve => child.once('exit', resolve)); }
    value.cleanup();
  }
});

test('ARCH-01 one coordinator runs independent jobs and retains each result', async () => {
  const value = jobFixture(true);
  try {
    fs.mkdirSync(value.archiveRoot);
    fs.writeFileSync(path.join(value.source, 'current.txt'), 'production-marker');
    fs.writeFileSync(path.join(value.archiveRoot, 'revision.txt'), 'archive-marker');
    value.config.tools = { restic: fakeRestic(value) };
    const loaded = loadServiceConfig(value.write());
    assert.equal(readJobOverview(loaded).archive.protection, 'OFFSITE_PENDING');
    const production = await runJobBackup(loaded, 'production-data');
    const archive = await runJobBackup(loaded, 'revision-archive');
    assert.equal(production.job_id, 'production-data');
    assert.equal(archive.job_id, 'revision-archive');
    assert.equal(production.receipt.result, 'PASS');
    assert.equal(archive.receipt.result, 'PASS');
    assert.notEqual(production.receipt.backup_set_id, archive.receipt.backup_set_id);
    const status = readJobOverview(loaded);
    assert.equal(status.state, 'READY');
    assert.equal(status.archive.protection, 'BACKED_UP');
    assert.deepEqual(status.jobs.map(job => [job.job_id, job.result]), [['production-data', 'PASS'], ['revision-archive', 'PASS']]);
    assert.ok(status.jobs.every(job => job.last_success_at));
    assert.equal(JSON.stringify(status).includes(value.root), false);
    assert.equal(fs.existsSync(path.join(value.state, 'production-data', 'status.json')), true);
    assert.equal(fs.existsSync(path.join(value.state, 'revision-archive', 'status.json')), true);
  } finally { value.cleanup(); }
});

test('ARCH-01 archive failure does not replace a successful production result', async () => {
  const value = jobFixture(true);
  try {
    fs.mkdirSync(value.archiveRoot);
    fs.writeFileSync(path.join(value.source, 'current.txt'), 'current');
    fs.writeFileSync(path.join(value.archiveRoot, 'old.txt'), 'old');
    value.config.tools = { restic: fakeRestic(value) };
    value.config.jobs[1].targets[0].repository += '-fail';
    const loaded = loadServiceConfig(value.write());
    await runJobBackup(loaded, 'production-data');
    await runJobBackup(loaded, 'revision-archive');
    const status = readJobOverview(loaded);
    assert.equal(status.state, 'DEGRADED');
    assert.equal(status.jobs[0].result, 'PASS');
    assert.equal(status.jobs[1].result, 'FAIL');
    assert.equal(status.jobs[0].finding_codes.length, 0);
    assert.deepEqual(status.jobs[1].finding_codes, ['TARGET_SNAPSHOT_FAILED']);
    assert.equal(status.archive.protection, 'FAILED');
  } finally { value.cleanup(); }
});

test('ARCH-01 CLI validates both modes and preserves the single-job default', () => {
  const value = jobFixture();
  try {
    fs.writeFileSync(path.join(value.source, 'current.txt'), 'current');
    value.config.tools = { restic: fakeRestic(value) };
    const file = value.write();
    const cli = (...args) => spawnSync(process.execPath, ['dist/cli/main.js', ...args, '--config', file], { encoding: 'utf8' });
    const validation = cli('config', 'validate');
    assert.equal(validation.status, 0, validation.stdout + validation.stderr);
    const backup = cli('backup');
    assert.equal(backup.status, 0, backup.stdout + backup.stderr);
    assert.equal(JSON.parse(backup.stdout).job_id, 'production-data');
    const status = cli('status');
    assert.equal(status.status, 0, status.stdout + status.stderr);
    assert.equal(JSON.parse(status.stdout).archive.enabled, false);
    assert.equal(JSON.parse(status.stdout).archive.protection, 'NOT_ENABLED');
    assert.equal(fs.existsSync(value.archiveRoot), false);
  } finally { value.cleanup(); }
});

test('ARCH-05 a new local commit remains pending until its own capture is backed up', async () => {
  const { ArchiveStore } = await import('../../dist/archive/store.js');
  const value = jobFixture(true);
  try {
    const store = new ArchiveStore(value.archiveRoot);
    const blob = store.putBlob('tenant-a', Buffer.from('old revision'));
    const first = { schema: 'isy.archive.package/v1', package_id: 'r00', tenant_id: 'tenant-a',
      entity_id: 'document', generation: 0, predecessor_root: null, metadata: {},
      objects: [{ name: 'source', sha256: blob.sha256, bytes: blob.bytes }] };
    const receipt = store.commitPackage(first);
    value.config.tools = { restic: fakeRestic(value) };
    const loaded = loadServiceConfig(value.write());
    await runJobBackup(loaded, 'revision-archive');
    assert.equal(readJobOverview(loaded).archive.protection, 'BACKED_UP');
    store.commitPackage({ ...first, package_id: 'r01', generation: 1, predecessor_root: receipt.root });
    assert.equal(readJobOverview(loaded).archive.protection, 'OFFSITE_PENDING');
    await runJobBackup(loaded, 'revision-archive');
    assert.equal(readJobOverview(loaded).archive.protection, 'BACKED_UP');
  } finally { value.cleanup(); }
});

async function quiescedJobFixture(t,references=false) {
  const value=jobFixture(references);
  const socket=path.join(value.root,'capture.sock');
  const tokenFile=path.join(value.root,'capture-token');
  fs.writeFileSync(tokenFile,'synthetic-capture-token',{mode:0o600});
  const paused=path.join(value.root,'paused');const captured=path.join(value.root,'captured-manifest.json');
  const calls=[];
  const server=http.createServer(async(req,res)=>{
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const body=JSON.parse(Buffer.concat(chunks).toString());calls.push(req.url);
    assert.equal(req.headers.authorization,'Bearer synthetic-capture-token');
    if(req.url==='/v1/captures')fs.writeFileSync(paused,'writes paused');
    else if(req.url==='/v1/captures/archive-references'){
      assert.equal(fs.existsSync(paused),true,'references must belong to the paused database');
      res.setHeader('content-type','application/json');
      res.end(JSON.stringify({schema:'isy.archive.requirements/v1',capture_id:body.capture_id,roots:[{tenant_id:'tenant-a',root:'a'.repeat(64)}]}));return;
    }else fs.unlinkSync(paused);
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify({schema:'isy.backup.capture/v1',capture_id:body.capture_id,
      state:req.url==='/v1/captures'?'PAUSED':'RESUMED'}));
  });
  await new Promise(resolve=>server.listen(socket,resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));value.cleanup();});
  value.config.jobs[0].consistency={strategy:'quiesced',socket,token_file:tokenFile,max_pause_seconds:120,...(references?{archive_references:true}:{})};
  const provider=fakeRestic(value);
  const check=`if (operation === 'backup') {
    const fs=require('node:fs');if(fs.existsSync(${JSON.stringify(paused)}))process.exit(37);
    fs.copyFileSync(require('node:path').join(args[args.indexOf('backup')+1],'manifest.json'),${JSON.stringify(captured)});
  }\n`;
  fs.writeFileSync(provider,fs.readFileSync(provider,'utf8').replace("if (operation === 'backup') process.stdout.write",check+"if (operation === 'backup') process.stdout.write"));
  value.config.tools={restic:provider};
  fs.writeFileSync(path.join(value.source,'current.txt'),'ordinary current content');
  return {...value,calls,paused,captured,loaded:loadServiceConfig(value.write())};
}

async function exerciseQuiescedJob(t,run=runJobBackup) {
  const value=await quiescedJobFixture(t);
  const result=await run(value.loaded,'production-data');
  assert.equal(result.receipt.result,'PASS','source capture must release writes before upload');
  assert.deepEqual(value.calls,['/v1/captures','/v1/captures/resume']);
  assert.equal(fs.existsSync(value.paused),false);
  const manifest=JSON.parse(fs.readFileSync(value.captured,'utf8'));
  assert.equal(manifest.consistency.strategy,'quiesced');assert.equal(manifest.consistency.state,'RESUMED');
  assert.equal(JSON.stringify(manifest).includes('synthetic-capture-token'),false);
}

test('ARCH-06 configured capture pauses before sources and resumes before offsite upload',exerciseQuiescedJob);

test('ARCH-06 failed source capture releases application writes and creates no offsite snapshot',async t=>{
  const value=await quiescedJobFixture(t);fs.rmSync(value.source,{recursive:true});
  const result=await runJobBackup(value.loaded,'production-data');
  assert.equal(result.receipt.result,'FAIL');assert.equal(result.receipt.targets.length,0);
  assert.deepEqual(readJobOverview(value.loaded).jobs[0].finding_codes,['SOURCE_CAPTURE_FAILED']);
  assert.equal(fs.existsSync(value.paused),false);
  assert.deepEqual(value.calls,['/v1/captures','/v1/captures/resume']);
});


test('ARCH-06 normal capture detects a mutant that holds writes during offsite upload',async t=>{
  const source=new URL('../../dist/operations/backup.js',import.meta.url);
  const filename=new URL(`../../dist/operations/capture-mutant-${crypto.randomUUID()}.js`,import.meta.url);
  const code=fs.readFileSync(source,'utf8');const from='await boundary?.release();';assert.ok(code.includes(from));
  fs.writeFileSync(filename,code.replace(from,'// mutation: omit application release'));
  t.after(()=>fs.unlinkSync(filename));
  const modified=await import(filename.href);
  const {resolveJob}=await import('../../dist/config/jobs.js');
  const {createCaptureBoundary}=await import('../../dist/runtime/captureBoundary.js');
  await assert.rejects(exerciseQuiescedJob(t,async(loaded,id)=>{
    const job=resolveJob(loaded,id);
    return {receipt:await modified.runBackup(job,new Date(),'local-manual',undefined,createCaptureBoundary(job.consistency))};
  }),{code:'CAPTURE_RESUME_FAILED',message:'Application writes have not resumed.'});
});


test('ARCH-06 archive-enabled capture records the paused tenant recovery roots without archive bodies',async t=>{
  const value=await quiescedJobFixture(t,true);
  const result=await runJobBackup(value.loaded,'production-data');assert.equal(result.receipt.result,'PASS');
  assert.deepEqual(value.calls,['/v1/captures','/v1/captures/archive-references','/v1/captures/resume']);
  const manifest=JSON.parse(fs.readFileSync(value.captured,'utf8'));
  assert.deepEqual(manifest.consistency.archive_requirements,{schema:'isy.archive.requirements/v1',roots:[{tenant_id:'tenant-a',root:'a'.repeat(64)}]});
  assert.equal(JSON.stringify(manifest).includes('synthetic-capture-token'),false);
});

test('ARCH-10 backup-only v2 scheduler applies its configured retention after backup',async t=>{
  const {EvidenceStore}=await import('../../dist/evidence/store.js');
  const value=jobFixture(false);let child;let errors='';
  const probe=net.createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
  value.config.tools={restic:fakeRestic(value)};
  value.config.service={heartbeat_interval_seconds:5,run_on_start:true,listen_address:'127.0.0.1',port,apply_retention:true};
  t.after(async()=>{if(child?.exitCode===null){const done=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGTERM');await done;}value.cleanup();});
  child=spawn(process.execPath,['dist/cli/main.js','serve','--config',value.write()],{stdio:['ignore','ignore','pipe']});child.stderr.on('data',bytes=>errors+=bytes);
  const store=new EvidenceStore(path.join(value.state,'production-data'));let proof;
  for(let n=0;n<200;n++){
    assert.equal(child.exitCode,null,errors);proof=store.latestReceipt(item=>item.operation.kind==='retention');
    if(proof)break;await new Promise(resolve=>setTimeout(resolve,25));
  }
  assert.equal(proof?.result,'PASS',errors);assert.equal(proof.operation.code,'RETENTION_PASS');
  assert.match(fs.readFileSync(path.join(value.root,'forgotten-snapshot'),'utf8'),/--keep-daily/u);
  assert.equal(fs.existsSync(value.archiveRoot),false,'backup-only scheduling adds no archive dependency');
});
