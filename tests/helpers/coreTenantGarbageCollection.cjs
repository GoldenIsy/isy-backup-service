'use strict';
// A disposable native Core consumer. The host test owns all containers, actual
// encrypted backups and independent restore verification.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=process.env.GC_FIXTURE_ROOT,tenant='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const log=console.log;console.log=()=>{};
const pool=require('/app/src/db').getAdminPool(),minio=require('/app/src/minioClient');
const {createLifecycleRepository}=require('/app/src/data-lifecycle/repository');
const {createLifecycleExecutor}=require('/app/src/data-lifecycle/executor');
const {createDeletedTenantAdapter}=require('/app/src/data-lifecycle/adapters/deletedTenants');
const {DocumentArchiveApplicationClient}=require('/app/src/services/documentArchiveApplicationClient');
const {startBackupCaptureServer}=require('/app/src/services/backupCaptureService');
const {createTenantRecoveryCapture}=require('/app/src/data-lifecycle/tenantPurgeInventory');
const {listExactObjectVersions}=require('/app/src/minio/objectRetirement');
const {RXDB_ATTACHMENT_BUCKET:bucket}=require('/app/src/minio/storage');
const signal=(name,data={})=>{const file=path.join(root,name+'.json');fs.writeFileSync(file+'.tmp',JSON.stringify(data),{mode:0o600});fs.renameSync(file+'.tmp',file);};
const wait=async name=>{for(let n=0;n<2400;n++){if(fs.existsSync(path.join(root,name+'.json')))return;await new Promise(r=>setTimeout(r,100));}throw new Error('Fixture signal missing: '+name);};
(async()=>{
  let close;
  try{
    // Reuse the same hash-bound released schema/control/ledger authority as
    // Core's supported-upgrade detector, then its actual migration runner.
    await require('/app/tools/test/database-migration/seed-previous-release').seedSupportedReleasePredecessor(pool);
    await require('/app/src/migrations').runMigrations({logger:{log(){},warn(){},error(){}}});
    await pool.query("SELECT set_config('app.migration_runtime_role',current_user,false)");
    for(const [id,name]of [[tenant,'Deleted source'],[other,'Surviving tenant']])await pool.query(`INSERT INTO public.tenant
      (id,name,status,config) VALUES($1,$2,'active',$3)`,[id,name,{fixture:{required_definition:'original configuration',name}}]);
    await pool.query(`INSERT INTO public.customer_public(id,tenant_id,name) VALUES
      ('33333333-3333-4333-8333-333333333333',$1,'Original relationship'),('44444444-4444-4444-8444-444444444444',$2,'Survivor relationship')`,[tenant,other]);
    // Populated synthetic temporary collector data must remain excluded from
    // recovery, while business rows and protected collector data stay covered.
    const {randomUUID,randomBytes}=require('node:crypto');
    const sourceId=randomUUID(),epoch=randomUUID(),windowId=randomUUID(),dimension=randomBytes(32);
    const day=new Date();day.setUTCHours(0,0,0,0);day.setUTCDate(day.getUTCDate()-15);
    const end=new Date(day.getTime()+86400000),created=new Date(day.getTime()+3600000),expires=new Date(end.getTime()+8*86400000);
    await pool.query(`INSERT INTO app.record_collector_source(source_id,product,component_local_id,active_epoch,epoch_state,
      profile_key,policy_version,capture_plan_code,collector_version,native_adapter_version)
      VALUES($1,'isyreport',$2,$3,'UNADMITTED','record-collector.synthetic-v1',1,'synthetic/v1','0.17.1','4')`,[sourceId,randomUUID(),epoch]);
    await pool.query(`INSERT INTO app.record_collector_window(tenant_id,window_id,source_id,source_epoch,
      metric_key,definition_version,profile_key,policy_version,window_kind,window_start,window_end,dimension_digest,
      membership_purpose,state,release_after,accept_until,member_count,created_at,expires_at)
      VALUES($1,$2,$3,$4,'documents.created',1,'record-collector.synthetic-v1',1,'UTC_DAY',$5,$6,$7,
      'CONTRIBUTOR','OPEN',$6::timestamptz+interval '1 day',$8,1,$9,$8)`,[tenant,windowId,sourceId,epoch,day,end,dimension,expires,created]);
    await pool.query(`INSERT INTO app.record_collector_window_key(tenant_id,window_id,key_material,created_at,expires_at)
      VALUES($1,$2,$3,$4,$5)`,[tenant,windowId,randomBytes(32),created,expires]);
    if(!await minio.bucketExists(bucket))await minio.makeBucket(bucket);await minio.setBucketVersioning(bucket,{Status:'Enabled'});
    const key=`tenant/${tenant}/original.bin`,survivor=`tenant/${other}/survivor.bin`;
    await minio.putObject(bucket,key,Buffer.from('original hidden tenant bytes'));await minio.putObject(bucket,key,Buffer.from('second hidden tenant bytes'));await minio.removeObject(bucket,key);
    await minio.putObject(bucket,survivor,Buffer.from('survivor bytes'));
    for(const [id,k]of [[tenant,key],[other,survivor]])await pool.query(`INSERT INTO public.pg_minio_object(tenant_id,bucket,object_key,ref_count,size) VALUES($1,$2,$3,0,28)`,[id,bucket,k]);
    await pool.query(`UPDATE public.tenant SET _deleted=true,status='suspended',deleted_at=clock_timestamp()-interval '31 days',purge_after=clock_timestamp()-interval '1 day' WHERE id=$1`,[tenant]);
    const backup=new DocumentArchiveApplicationClient({socketPath:path.join(root,'application.sock'),tokenFile:path.join(root,'application.token')});
    const repository=createLifecycleRepository({pool});
    const compose=()=>{const adapter=createDeletedTenantAdapter({pool,minioClient:minio,repository,backup,targetId:'offsite',stepObjects:1});
      return {adapter,executor:createLifecycleExecutor({repository,adapters:{'tenant.deleted':adapter},logger:{error:entry=>signal('last-error',{entry})}})};};
    let {adapter,executor}=compose();const candidate=(await adapter.discover({tenantId:tenant})).items[0],proof=await adapter.inspect(candidate);
    await repository.control('tenant.deleted');
    const work=await repository.enqueue({resourceClass:'tenant.deleted',tenantId:tenant,resourceKey:tenant,candidate,sourceProof:proof,policyRevision:proof.policyRevision,dueAt:proof.dueAt});
    const advance=()=>pool.query("UPDATE app.data_lifecycle_work SET available_at=clock_timestamp() WHERE id=$1 AND state='WAITING'",[work]);
    close=await startBackupCaptureServer({pool,socket:path.join(root,'capture.sock'),token:'synthetic-gc-capture',minioClient:minio,
      tenantRecoveryCapture:createTenantRecoveryCapture({minioClient:minio})});
    const initial=await executor.runOne({resourceClass:'tenant.deleted'});assert.equal(initial.reason,'VERIFIED_RECOVERY_POINT_REQUIRED',JSON.stringify(initial));
    const op=(await pool.query('SELECT * FROM app.tenant_purge_operation WHERE work_id=$1',[work])).rows[0];
    signal('ready',{tenant,other,work,coverage:op.plan.coverage,inventory:op.inventory});
    await wait('backup-verified');
    await advance();const partial=await executor.runOne({resourceClass:'tenant.deleted'});assert.equal(partial.reason,'TENANT_OBJECT_BATCH_PENDING',JSON.stringify(partial));
    signal('partial',{work});await wait('continue');
    ({adapter,executor}=compose());let result;
    for(let pass=0;pass<20;pass++){
      await advance();result=await executor.runOne({resourceClass:'tenant.deleted'});
      if(result.state==='COMPLETED')break;
      assert.ok(['TENANT_OBJECT_BATCH_PENDING','TENANT_SQL_BATCH_PENDING'].includes(result.reason),JSON.stringify(result));
    }
    assert.equal(result.state,'COMPLETED',JSON.stringify(result));
    assert.equal((await listExactObjectVersions({client:minio,bucket,objectKey:key})).versions.length,0);
    assert.equal((await pool.query('SELECT count(*)::integer AS count FROM public.customer_public WHERE tenant_id=$1',[tenant])).rows[0].count,0);
    assert.equal((await pool.query('SELECT name FROM public.customer_public WHERE tenant_id=$1',[other])).rows[0].name,'Survivor relationship');
    const final=(await pool.query('SELECT phase,purge_completed_at,recoverable_until FROM app.tenant_purge_operation WHERE work_id=$1',[work])).rows[0];
    assert.equal(final.phase,'COMPLETED');assert.ok(new Date(final.recoverable_until)-new Date(final.purge_completed_at)>=30*86400000);
    signal('purged',{...final,other_unchanged:true,original_versions_absent:true});
    await wait('restored');
    assert.equal((await pool.query('SELECT name FROM public.customer_public WHERE tenant_id=$1',[other])).rows[0].name,'Survivor relationship');
    signal('done',{result:'PASS',other_unchanged:true,original_versions_absent:true});log(JSON.stringify({result:'PASS'}));
  }catch(error){signal('failed',{code:error.code??error.name,message:error.message,
    ...(error.relation?{relation:error.relation}:{}),...(error.column?{column:error.column}:{})});process.exitCode=1;}
  finally{if(close)await close();await pool.end();}
})();
