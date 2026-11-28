'use strict';
const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const {spawn}=require('node:child_process');const {Pool}=require('/app/node_modules/pg');const {Client}=require('/app/node_modules/minio');
const {archiveKernelFixture}=require('/app/tests/fixtures/documentArchiveKernel');
const {schema,RELATIONS}=require('/app/src/services/documentArchiveKernelContract');
const {DocumentArchiveApplicationClient}=require('/app/src/services/documentArchiveApplicationClient');
const {readArchiveDocumentRevisionHistory,readArchiveDocumentRevisionSource,readArchiveDocumentBlob}=require('/app/src/services/documentArchiveReadService');

(async()=>{
  const root=process.env.TRANSFER_FIXTURE_ROOT;const host=process.env.TRANSFER_PG_HOST;const objectHost=process.env.TRANSFER_OBJECT_HOST;
  assert.ok(root&&host&&objectHost);assert.match(host,/^archive-transfer-pg-/u);
  const admin=new Pool({connectionString:`postgresql://postgres@${host}:5432/postgres`});
  const sourceUrl=`postgresql://postgres@${host}:5432/legacy`,targetUrl=`postgresql://postgres@${host}:5432/current`;
  let source,target,mutated;
  try{
    let ready=false;for(let n=0;n<100;n++){try{await admin.query('SELECT 1');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}
    assert.ok(ready);await admin.query('CREATE DATABASE legacy');await admin.query('CREATE DATABASE current');
    source=new Pool({connectionString:sourceUrl});target=new Pool({connectionString:targetUrl});
    const smoke=process.env.TRANSFER_SMOKE==='1';
    const fixture=archiveKernelFixture(smoke?require('/app/tests/fixtures/documentArchiveRender').archiveRenderFixture():{includeOpenReview:true});const tenant=fixture.identity.tenantId,document=fixture.identity.documentId;
    const freshDocument=fixture.uid(9900);
    if(!smoke)fixture.row('document_revision_candidate',{id:fixture.uid(9901),document_id:freshDocument,state:'OPEN',
      target_revision_number:0,active_attempt_id:null,committed_revision_id:null,predecessor_revision_id:null,
      reason_category:'INITIAL_ISSUE',change_reason:'Current document without released history'});
    if(!smoke){
      for(const [index,action]of ['RESET_AUTHORING','ADOPT_FORWARD'].entries())fixture.row('document_revision_command_receipt',{
        command_id:fixture.uid(9800+index),candidate_id:null,revision_id:null,action,command_digest:'sha256:'+'c'.repeat(64),
        result_code:'APPLIED',result_json:{retainedOriginal:true,action}});
      fixture.row('document_revision_command_receipt',{command_id:fixture.uid(9802),document_id:freshDocument,
        candidate_id:null,revision_id:null,action:'RESET_AUTHORING',command_digest:'sha256:'+'d'.repeat(64),
        result_code:'APPLIED',result_json:{currentDraft:true}});
      const catalog=fixture.blob(require('/app/src/services/documentArchiveKernelContract').canonicalArchiveJson(fixture.catalog));
      fixture.row('document_archive_generation',{id:fixture.uid(500),target_id:fixture.uid(501),generation_number:1,
        predecessor_generation_id:null,state:'VERIFIED',corpus_hash:catalog.content_hash,catalog_blob_id:catalog.id,
        revision_count:2,blob_count:fixture.records.document_blob.length,failure_code:null});
    }
    const minio=new Client({endPoint:objectHost,port:9000,useSSL:false,accessKey:'synthetic',secretKey:'synthetic-only'});
    ready=false;for(let n=0;n<100;n++){try{await minio.makeBucket('legacy-revisions');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}
    assert.ok(ready);
    await minio.makeBucket('review-working');await minio.setBucketVersioning('review-working',{Status:'Enabled'});
    for(const blob of fixture.records.document_blob){
      const bytes=fixture.content.get(blob.content_hash);const key='blobs/'+blob.content_hash.slice(7);
      await minio.putObject('legacy-revisions',key,bytes,bytes.length);
      fixture.row('document_storage_occurrence',{id:fixture.uid(5000+Number(blob.id)),blob_id:blob.id,storage_tier:'ACTIVE',
        bucket:'legacy-revisions',object_key:key,object_version:null,status:'AVAILABLE',first_verified_at:'2026-11-10T10:00:00.000Z',
        last_verified_at:'2026-11-10T10:00:00.000Z',expires_at:null});
    }
    // An actual current PDF locator, in addition to blueprint inputs in blob storage.
    for(const artifact of fixture.records.document_review_rendition_artifact){
      artifact.bucket='legacy-revisions';artifact.object_key='renditions/'+artifact.id;
      const bytes=fixture.content.get(artifact.content_hash);await minio.putObject(artifact.bucket,artifact.object_key,bytes,bytes.length);
    }
    await source.query(`CREATE SCHEMA app;CREATE FUNCTION app.require_tenant_id() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT current_setting('app.tenant_id')::uuid$$;
      CREATE TABLE public.tenant(id uuid PRIMARY KEY);
      CREATE TABLE public.pg_workorder_document(id uuid PRIMARY KEY,tenant_id uuid NOT NULL,document_code_version smallint NOT NULL,
        input_data jsonb NOT NULL,revision_number integer NOT NULL,current_formal_revision_id uuid,_deleted boolean NOT NULL DEFAULT false,UNIQUE(tenant_id,id));
      CREATE VIEW public.document_formal_current_projection AS SELECT tenant_id,id AS document_id,revision_number,current_formal_revision_id AS revision_id FROM public.pg_workorder_document;
      CREATE TABLE public.current_business(id bigint PRIMARY KEY,precise_time timestamptz,payload jsonb,bytes bytea);
      INSERT INTO public.current_business VALUES(9007199254740993,'2026-11-10T10:00:00.123456Z','{"value":"current-only-marker"}',decode('000102ff','hex'));
      CREATE FUNCTION app.prevent_document_revision_immutable_mutation() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'immutable' USING ERRCODE='55000';END$$;`);
    // This predecessor-DDL fixture needs the current archive reader's minimal
    // identity input, as Core's documentArchiveScenario does. Native lifecycle
    // qualification owns migration311's backfill, full layout and retirement.
    await source.query(`CREATE TABLE public.workorder_document_lifecycle_identity(
      id uuid PRIMARY KEY,tenant_id uuid NOT NULL,document_code_version smallint NOT NULL);
      ALTER TABLE public.workorder_document_lifecycle_identity ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.workorder_document_lifecycle_identity FORCE ROW LEVEL SECURITY;
      CREATE POLICY tenant_isolation ON public.workorder_document_lifecycle_identity
        USING(tenant_id=app.require_tenant_id()) WITH CHECK(tenant_id=app.require_tenant_id())`);
    for(const name of RELATIONS){const def=schema.$defs[name];await source.query(`CREATE TABLE public.${name}(${Object.entries(def['x-sql-types'])
      .map(([column,type])=>'"'+column+'" '+type).join(',')},PRIMARY KEY(${def['x-primary-key'].join(',')}))`);}
    await source.query('ALTER TABLE public.document_revision ADD UNIQUE(tenant_id,document_id,id)');
    for(const name of ['document_revision_candidate','document_review_attempt','document_blueprint','document_generation_receipt','document_archive_generation'])
      await source.query(`ALTER TABLE public.${name} ADD UNIQUE(tenant_id,document_id,id)`);
    await source.query(`CREATE TABLE public.document_archive_job(id uuid PRIMARY KEY,tenant_id uuid,document_id uuid,
      archive_generation_id uuid,trigger_revision_id uuid,state text,
      FOREIGN KEY(tenant_id,document_id,archive_generation_id) REFERENCES public.document_archive_generation(tenant_id,document_id,id),
      FOREIGN KEY(tenant_id,document_id,trigger_revision_id) REFERENCES public.document_revision(tenant_id,document_id,id))`);
    await source.query('CREATE TABLE public.document_job_queue(id uuid PRIMARY KEY,tenant_id uuid NOT NULL,UNIQUE(tenant_id,id))');
    await source.query(fs.readFileSync('/app/db/migrations/178_document_review_generation_requests.sql','utf8'));
    await source.query(`ALTER TABLE public.pg_workorder_document ADD CONSTRAINT current_formal FOREIGN KEY(tenant_id,id,current_formal_revision_id)
      REFERENCES public.document_revision(tenant_id,document_id,id) DEFERRABLE INITIALLY DEFERRED;
      ALTER TABLE public.document_revision_candidate ADD CONSTRAINT committed_formal FOREIGN KEY(tenant_id,document_id,committed_revision_id)
      REFERENCES public.document_revision(tenant_id,document_id,id) DEFERRABLE INITIALLY DEFERRED;
      ALTER TABLE public.document_revision ADD CONSTRAINT previous_formal FOREIGN KEY(tenant_id,document_id,predecessor_revision_id)
      REFERENCES public.document_revision(tenant_id,document_id,id) DEFERRABLE INITIALLY DEFERRED;`);
    const client=await source.connect();try{
      await client.query('BEGIN');await client.query('INSERT INTO public.tenant VALUES($1)',[tenant]);
      await client.query('INSERT INTO public.pg_workorder_document(id,tenant_id,document_code_version,input_data,revision_number,current_formal_revision_id) VALUES($1,$2,1,$3,1,$4)',
        [document,tenant,{value:'current-work-only-marker'},fixture.records.document_revision[1].id]);
      if(!smoke)await client.query('INSERT INTO public.pg_workorder_document(id,tenant_id,document_code_version,input_data,revision_number) VALUES($1,$2,1,$3,0)',
        [freshDocument,tenant,{value:'current-without-history'}]);
      for(const name of RELATIONS)for(const row of fixture.records[name]){
        const columns=Object.keys(row);await client.query(`INSERT INTO public.${name}(${columns.join(',')}) VALUES(${columns.map((_,i)=>'$'+(i+1)).join(',')})`,
          columns.map(column=>schema.$defs[name]['x-sql-types'][column]==='jsonb'&&row[column]!==null?JSON.stringify(row[column]):row[column]));
      }
      for(const [index,attempt] of fixture.records.document_review_attempt.entries()){
        const job=fixture.uid(10000+index),receipt=fixture.records.document_generation_receipt.find(row=>row.review_attempt_id===attempt.id);
        await client.query('INSERT INTO public.document_job_queue VALUES($1,$2)',[job,tenant]);
        await client.query(`INSERT INTO public.document_review_generation_request(id,command_id,tenant_id,document_id,candidate_id,
          review_attempt_id,blueprint_id,request_digest,state,queue_job_id,generation_receipt_id,requested_by_subject_id,requested_at,completed_at)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,'SUCCEEDED',$9,$10,'synthetic-actor','2026-11-10T10:00:00Z','2026-11-10T10:00:01Z')`,
          [fixture.uid(11000+index),fixture.uid(12000+index),tenant,document,attempt.candidate_id,attempt.id,attempt.blueprint_id,
            'sha256:'+'a'.repeat(64),job,receipt.id]);
      }
      if(!smoke)await client.query("INSERT INTO public.document_archive_job VALUES($1,$2,$3,$4,$5,'SUCCEEDED')",
        [fixture.uid(502),tenant,document,fixture.uid(500),fixture.records.document_revision[1].id]);
      await client.query('COMMIT');
    }finally{client.release();}
    await source.query(`INSERT INTO public.workorder_document_lifecycle_identity(id,tenant_id,document_code_version)
      SELECT id,tenant_id,document_code_version FROM public.pg_workorder_document`);
    for(const name of ['283_document_archive_production_references.sql','285_document_archive_identity_layout.sql','286_document_archive_working_retirement.sql',
      '301_document_archive_review_generation_handoff.sql'])
      await source.query(fs.readFileSync('/app/db/migrations/'+name,'utf8'));
    await source.query(fs.readFileSync('/app/db/migrations/301_document_archive_review_generation_handoff.sql','utf8'));
    await assert.rejects(source.query('UPDATE public.document_review_generation_request SET candidate_id=NULL'),{code:'55000'});
    if(process.env.ISY_ARCHIVE_SQL_DELTA_OUTPUT){
      const observed=await require('/app/src/schemaContract').buildSchemaContract(source);
      const publicSchema=observed.schemas.find(row=>row.name==='public'),appSchema=observed.schemas.find(row=>row.name==='app');
      fs.writeFileSync(path.join(root,'review-request-schema-delta.json'),JSON.stringify({table:publicSchema.tables.find(row=>row.name==='document_review_generation_request'),
        candidateTrigger:publicSchema.tables.find(row=>row.name==='document_revision_candidate').triggers.filter(row=>row.trigger_name==='trg_document_archive_review_requests'),
        functions:appSchema.functions.filter(row=>['document_archive_review_request_handoff_allowed','handoff_document_archive_review_requests',
          'protect_document_review_generation_request_identity','protect_document_review_generation_request_transition'].includes(row.routine_name))}),{mode:0o600});
    }
    await source.query(`CREATE TRIGGER immutable_source BEFORE DELETE OR UPDATE ON public.document_revision
      FOR EACH ROW EXECUTE FUNCTION app.prevent_document_revision_immutable_mutation()`);
    const files={source:'source-url',target:'target-url',access:'object-access',secret:'object-secret'};
    for(const [name,value] of [['source',sourceUrl],['target',targetUrl],['access','synthetic'],['secret','synthetic-only']])
      fs.writeFileSync(path.join(root,files[name]),value,{mode:0o600});
    const native=path.join(root,'native/usr/lib/postgresql/16/bin');
    const config={schema:'isyreport.document-archive-transition/v1',source_database:'legacy',target_database:'current',
      source_database_url_file:path.join(root,files.source),target_database_url_file:path.join(root,files.target),
      archive:{socket:path.join(root,'application.sock'),token_file:path.join(root,'token')},
      legacy_object_store:{endpoint:objectHost,port:9000,use_ssl:false,access_key_file:path.join(root,files.access),secret_key_file:path.join(root,files.secret)},
      working_object_store:{bucket:'review-working'},
      work_directory:path.join(root,'transition'),actor:'synthetic-transition-operator',tools:Object.fromEntries(['pg_dump','pg_restore','psql'].map(name=>[name,path.join(native,name)]))};
    fs.writeFileSync(path.join(root,'transition-config.json'),JSON.stringify(config),{mode:0o600});
    const result=await new Promise(resolve=>{const child=spawn(process.execPath,['/app/tools/prepareDocumentArchiveTransition.js','--config',path.join(root,'transition-config.json')],
      {stdio:['ignore','pipe','pipe'],env:process.env});let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
      child.once('exit',code=>resolve({code,stdout,stderr}));});
    if(result.code!==0){for(const name of ['pg_dump','pg_restore','psql']){const file=path.join(root,'transition',name+'.stderr');
      if(fs.existsSync(file))process.stderr.write(fs.readFileSync(file,'utf8').slice(-4000));}}
    assert.equal(result.code,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),{result:'PREPARED',documents:1,cutover_performed:false});
    assert.equal((await source.query('SELECT count(*)::integer AS count FROM public.document_revision')).rows[0].count,2);
    assert.equal((await source.query('SELECT app.document_archive_identity_layout_active() AS active')).rows[0].active,false);
    assert.equal((await source.query('SELECT count(*)::integer AS count FROM public.document_archive_job')).rows[0].count,smoke?0:1);
    await assert.rejects(source.query('DELETE FROM public.document_revision'),{code:'55000'});
    assert.equal((await target.query('SELECT count(*)::integer AS count FROM public.document_revision')).rows[0].count,0);
    assert.equal((await target.query('SELECT count(*)::integer AS count FROM public.document_archive_job')).rows[0].count,0);
    const requests=(await target.query('SELECT * FROM public.document_review_generation_request ORDER BY id')).rows;
    assert.equal(requests.length,smoke?2:3);
    assert.equal(requests.filter(row=>row.archive_source_root!==null&&row.candidate_id===null).length,2);
    if(!smoke)assert.equal(requests[2].candidate_id,fixture.records.document_review_attempt[2].candidate_id);
    if(!smoke)await assert.rejects(target.query('UPDATE public.document_review_generation_request SET candidate_id=NULL WHERE archive_source_root IS NULL'),{code:'55000'});
    const assertCurrentReview=async pool=>{
      const expected=fixture.records.document_revision_candidate.filter(row=>row.state==='OPEN')
        .map(({id,state,active_attempt_id,predecessor_revision_id})=>({id,state,active_attempt_id,predecessor_revision_id})).sort((a,b)=>a.id.localeCompare(b.id));
      assert.deepEqual((await pool.query('SELECT id,state,active_attempt_id,predecessor_revision_id FROM public.document_revision_candidate ORDER BY id')).rows,expected);
    };
    if(!smoke){
      const candidate=fixture.records.document_revision_candidate.find(row=>row.state==='OPEN'&&row.document_id===document);
      await assertCurrentReview(target);
      const attempt=(await target.query('SELECT * FROM public.document_review_attempt')).rows;
      assert.equal(attempt.length,1);assert.equal(attempt[0].state,'READY');assert.equal(attempt[0].id,candidate.active_attempt_id);
      const input=(await target.query(`SELECT blob.content_hash,occurrence.* FROM public.document_blueprint_entry entry
        JOIN public.document_blob blob ON blob.id=entry.blob_id JOIN public.document_storage_occurrence occurrence ON occurrence.blob_id=blob.id
        WHERE entry.logical_path='inputs/document.json' AND occurrence.status='AVAILABLE'`)).rows[0];
      assert.equal(input.bucket,'review-working');assert.ok(input.object_version);
      const chunks=[];for await(const part of await minio.getObject(input.bucket,input.object_key,{versionId:input.object_version}))chunks.push(part);
      assert.equal(JSON.parse(Buffer.concat(chunks)).value,'historical-input-2');
      const artifact=(await target.query('SELECT * FROM public.document_review_rendition_artifact')).rows[0];
      assert.equal(artifact.bucket,'review-working');assert.ok(artifact.object_version);
      assert.equal((await minio.statObject(artifact.bucket,artifact.object_key,{versionId:artifact.object_version})).size,Number(artifact.size_bytes));
    }else assert.equal((await target.query('SELECT count(*)::integer AS count FROM public.document_blob')).rows[0].count,0);
    const current=await target.query("SELECT id::text,to_char(precise_time AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US') AS at,payload,encode(bytes,'hex') AS bytes FROM public.current_business");
    assert.deepEqual(current.rows,[{id:'9007199254740993',at:'2026-11-10 10:00:00.123456',payload:{value:'current-only-marker'},bytes:'000102ff'}]);
    assert.equal((await target.query('SELECT input_data FROM public.pg_workorder_document WHERE id=$1',[document])).rows[0].input_data.value,'current-work-only-marker');
    const archive=new DocumentArchiveApplicationClient({socketPath:config.archive.socket,tokenFile:config.archive.token_file});
    if(!smoke){
      const {readArchivedRevisionCommand}=require('/app/src/services/documentArchiveWorkingRetirement');
      for(const [index,action]of ['RESET_AUTHORING','ADOPT_FORWARD'].entries()){
        const receipt=await readArchivedRevisionCommand({client:target,tenantId:tenant,commandId:fixture.uid(9800+index),archive});
        assert.deepEqual(receipt.result_json,{retainedOriginal:true,action});assert.equal(receipt.action,action);
      }
      assert.deepEqual((await target.query('SELECT result_json FROM public.document_revision_command_receipt WHERE command_id=$1',
        [fixture.uid(9802)])).rows[0].result_json,{currentDraft:true});
    }
    const history=await readArchiveDocumentRevisionHistory({client:target,tenantId:tenant,documentLookup:fixture.identity.documentCode,archive});
    assert.deepEqual(history.revisions.map(row=>row.revisionNumber),[1,0]);
    const old=await readArchiveDocumentRevisionSource({client:target,tenantId:tenant,documentId:document,revisionId:fixture.records.document_revision[0].id,archive});
    const entry=old.kernel.records.document_blueprint_entry.find(row=>row.blueprint_id===old.revision.blueprint_id&&row.logical_path==='inputs/document.json');
    const original=await readArchiveDocumentBlob({archive,source:old,blobId:entry.blob_id});
    assert.equal(JSON.parse(original.toString()).value,'historical-input-0');
    assert.equal((await minio.statObject('legacy-revisions','blobs/'+fixture.records.document_blob[0].content_hash.slice(7))).size,fixture.content.get(fixture.records.document_blob[0].content_hash).length);
    if(smoke){await require('/smoke/archiveSmokeConsumer.cjs')({root,source,target,admin,minio,fixture,archive});return;}
    // Mutate the real omission list, then use the same normal SQL absence
    // assertion. Only a second disposable target is changed by this phase.
    await admin.query('CREATE DATABASE mutated');
    const preload=path.join(root,'mutant-preload.cjs');
    fs.writeFileSync(preload,`const Module=require('node:module'),fs=require('node:fs');
const original=Module._extensions['.js'];
Module._extensions['.js']=function(mod,filename){
 if(filename!=='/app/src/services/documentArchiveSourceTransfer.js')return original(mod,filename);
 const source=fs.readFileSync(filename,'utf8'),needle="...excluded.flatMap(relation=>['--exclude-table-data','public.'+relation])";
 if(!source.includes(needle))throw new Error('mutation target missing');
 mod._compile(source.replace(needle,"...excluded.filter(relation=>relation!=='document_revision').flatMap(relation=>['--exclude-table-data','public.'+relation])"),filename);
};`,{mode:0o600});
    const mutantUrl=`postgresql://postgres@${host}:5432/mutated`;
    fs.writeFileSync(path.join(root,'mutant-url'),mutantUrl,{mode:0o600});
    const mutantConfig={...config,target_database:'mutated',target_database_url_file:path.join(root,'mutant-url'),work_directory:path.join(root,'mutant-transition')};
    fs.writeFileSync(path.join(root,'mutant-config.json'),JSON.stringify(mutantConfig),{mode:0o600});
    const mutantExit=await new Promise(resolve=>{const child=spawn(process.execPath,['/app/tools/prepareDocumentArchiveTransition.js','--config',path.join(root,'mutant-config.json')],
      {stdio:'ignore',env:{...process.env,NODE_OPTIONS:'--require='+preload}});child.once('exit',resolve);});
    assert.equal(mutantExit,1,'normal final readback must reject the historical-body dump mutation');
    assert.equal(fs.existsSync(path.join(root,'mutant-transition','receipt.json')),false);
    mutated=new Pool({connectionString:mutantUrl});
    const assertNoHistory=async pool=>assert.equal((await pool.query('SELECT count(*)::integer AS count FROM public.document_revision')).rows[0].count,0);
    await assertNoHistory(target);await assert.rejects(assertNoHistory(mutated),{code:'ERR_ASSERTION'});
    await mutated.end();mutated=null;
    // Omit the current candidate data from the real dump. Final readback must
    // catch the lost sessions and refuse a PREPARED receipt.
    await admin.query('CREATE DATABASE lost_work');
    const workingPreload=path.join(root,'working-mutant-preload.cjs');
    fs.writeFileSync(workingPreload,`const Module=require('node:module'),fs=require('node:fs'),original=Module._extensions['.js'];
Module._extensions['.js']=function(mod,filename){
 if(filename!=='/app/src/services/documentArchiveSourceTransfer.js')return original(mod,filename);
 const source=fs.readFileSync(filename,'utf8'),needle='.filter(relation=>!working[relation].length)';
 if(!source.includes(needle))throw new Error('working mutation target missing');
 mod._compile(source.replace(needle,".filter(relation=>relation==='document_revision_candidate'||!working[relation].length)"),filename);
};`,{mode:0o600});
    const lostUrl=`postgresql://postgres@${host}:5432/lost_work`;
    fs.writeFileSync(path.join(root,'lost-url'),lostUrl,{mode:0o600});
    fs.writeFileSync(path.join(root,'lost-config.json'),JSON.stringify({...config,target_database:'lost_work',
      target_database_url_file:path.join(root,'lost-url'),work_directory:path.join(root,'lost-transition')}),{mode:0o600});
    const lost=await new Promise(resolve=>{const child=spawn(process.execPath,['/app/tools/prepareDocumentArchiveTransition.js','--config',path.join(root,'lost-config.json')],
      {stdio:['ignore','ignore','pipe'],env:{...process.env,NODE_OPTIONS:'--require='+workingPreload}});let stderr='';
      child.stderr.on('data',chunk=>stderr+=chunk);child.once('exit',code=>resolve({code,stderr}));});
    assert.equal(lost.code,1);assert.match(lost.stderr,/DOCUMENT_ARCHIVE_TRANSFER_TOOL_FAILED/u);
    assert.match(fs.readFileSync(path.join(root,'lost-transition','psql.stderr'),'utf8'),/foreign key constraint/u);
    assert.equal(fs.existsSync(path.join(root,'lost-transition','receipt.json')),false);
    mutated=new Pool({connectionString:lostUrl});
    assert.equal((await mutated.query("SELECT to_regclass('public.document_revision_candidate') AS relation")).rows[0].relation,null,
      'failed native FK admission must roll back the entire replacement');
    process.stdout.write(JSON.stringify({result:'PASS',original_preserved:true,current_rows_lossless:true,history_bodies_absent:true,
      active_review_preserved:true,current_without_history_preserved:true,working_files_relocated:true,working_loss_mutant_detected:true,
      code_lookup:true,body_omission_mutant_detected:true,revisions:2}));
  }finally{await Promise.allSettled([source?.end(),target?.end(),mutated?.end(),admin.end()]);}
})().catch(error=>{process.stderr.write(String(error.stack)+'\n');process.exitCode=1;});
