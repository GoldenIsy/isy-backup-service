'use strict';
const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');const {Pool}=require('/app/node_modules/pg');const {Client}=require('/app/node_modules/minio');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const wait=async file=>{for(let n=0;n<6000;n++){if(fs.existsSync(file))return;await new Promise(resolve=>setTimeout(resolve,50));}throw new Error('smoke phase timed out: '+path.basename(file));};

module.exports=async function({root,source,target,admin,minio,fixture,archive}){
  const {startBackupCaptureServer}=require('/app/src/services/backupCaptureService');
  const {createTenantObjectFencedMinioClient}=require('/app/src/installationAgent/tenantMobilityObjectFence');
  const {listBackupDocumentArchiveRoots}=require('/app/src/services/documentArchiveReferenceRepository');
  const native=require('/app/db/schema.direct-active.contract.json').schemas;
  // Empty adjacent families use their checked column definitions. Their actual
  // records/retirement have separate native proof; this smoke owns00/01 roots.
  const adjacent=['document_archive_reproduction_reference','document_archive_access_reference','document_archive_manual_reference',
    'document_archive_acceptance_reference','document_archive_terminal_reference','workorder_archive_reference',
    'document_render_profile_compatibility_qualification','business_payload_retirement_receipt'].map(name=>['public',name]);
  adjacent.push(['app','data_lifecycle_work']);
  for(const [schemaName,name] of adjacent){
    const table=native.find(group=>group.name===schemaName).tables.find(table=>table.name===name);assert.ok(table);
    await target.query(`CREATE TABLE ${schemaName}.${name}(${table.columns.map(column=>'"'+column.column_name+'" '+column.data_type).join(',')})`);
  }
  const files=createTenantObjectFencedMinioClient({pool:target,minioClient:minio});
  await minio.makeBucket('capture-current');const key='tenant/'+fixture.identity.tenantId+'/current.txt',bytes=Buffer.from('current-file-version-one');
  await files.putObject('capture-current',key,bytes);
  await target.query('CREATE TABLE public.current_document(id integer PRIMARY KEY,file_key text,content_sha256 text,version integer)');
  await target.query('INSERT INTO public.current_document VALUES(1,$1,$2,1)',[key,hash(bytes)]);
  const stop=await startBackupCaptureServer({pool:target,socket:path.join(root,'capture.sock'),token:'synthetic-capture-token',archiveReferences:listBackupDocumentArchiveRoots});
  fs.writeFileSync(path.join(root,'smoke-ready'),'ready');
  let recovered;
  try{
    await wait(path.join(root,'capture-complete'));await stop();
    await Promise.all([source.end(),target.end(),admin.end()]);
    fs.writeFileSync(path.join(root,'source-disconnected'),'done');
    await wait(path.join(root,'pair-restored'));
    recovered=new Pool({host:process.env.TRANSFER_RESTORE_PG_HOST,user:'postgres',database:'recovered'});
    const restoredFiles=new Client({endPoint:process.env.TRANSFER_RESTORE_OBJECT_HOST,port:9000,useSSL:false,accessKey:'synthetic',secretKey:'synthetic-only'});
    const current=(await recovered.query('SELECT * FROM public.current_document')).rows[0];
    const chunks=[];for await(const chunk of await restoredFiles.getObject('recovered-current',current.file_key))chunks.push(chunk);
    const restoredBytes=Buffer.concat(chunks);assert.equal(restoredBytes.toString(),'current-file-version-one');assert.equal(hash(restoredBytes),current.content_sha256);
    assert.equal(current.version,1);assert.equal((await recovered.query('SELECT count(*)::integer AS count FROM public.document_revision')).rows[0].count,0);
    const {DocumentArchiveApplicationClient}=require('/app/src/services/documentArchiveApplicationClient');
    const cold=new DocumentArchiveApplicationClient({socketPath:path.join(root,'application.sock'),tokenFile:path.join(root,'token'),recoverMissing:true});
    const read=require('/app/src/services/documentArchiveReadService');
    const history=await read.readArchiveDocumentRevisionHistory({client:recovered,archive:cold,tenantId:fixture.identity.tenantId,documentLookup:fixture.identity.documentCode});
    assert.deepEqual(history.revisions.map(row=>row.revisionNumber),[1,0]);
    const old=fixture.records.document_revision[0];
    const manifest=await require('/app/src/services/documentRevisionReproductionService').resolveDocumentRevisionReproductionManifest({
      client:recovered,archive:cold,tenantId:fixture.identity.tenantId,documentId:fixture.identity.documentId,revisionId:old.id,blueprintId:old.blueprint_id,
      job:{id:fixture.uid(9700),tenant_id:fixture.identity.tenantId,data:{requested_format:'PDF'}},
      objectLoader(){throw new Error('restored historical render tried the original source');}});
    assert.equal(manifest.input.canonicalData.DOC.title,'Historic title 0');
    const result=await require('/app/src/sidecarPDFworker/execution/historicRenderSupervisor').executeHistoricRenderService({
      manifest,serviceUrl:'http://devbranch-historic-renderer-1:5502/v1/render',timeoutMs:120000});
    assert.equal(result.pdf.subarray(0,5).toString(),'%PDF-');assert.ok(result.docx?.length);
    assert.equal(result.isolation_evidence.processBoundary,'ISOLATED_RENDER_SERVICE');
    assert.equal(result.isolation_evidence.credentialEnvironment,'ABSENT');
    const text=spawnSync('pdftotext',['-','-'],{input:result.pdf,encoding:'utf8',timeout:15000});assert.equal(text.status,0);
    assert.match(text.stdout,/Historic title 0/u);assert.match(text.stdout,/Template revision 1/u);assert.match(text.stdout,/Revision: 00/u);
    assert.doesNotMatch(text.stdout,/Historic title 1|current-work-only-marker|current-file-version-one/u);
    fs.writeFileSync(path.join(root,'old-document.pdf'),result.pdf,{mode:0o600});fs.writeFileSync(path.join(root,'old-document.docx'),result.docx,{mode:0o600});
    fs.writeFileSync(path.join(root,'render-passed'),'PASS');
    await wait(path.join(root,'request-recovery'));
    const recoveredOld=await read.readArchiveDocumentRevisionSource({client:recovered,archive:cold,tenantId:fixture.identity.tenantId,
      documentId:fixture.identity.documentId,revisionId:old.id});
    assert.equal(recoveredOld.revision.change_reason,'Reason 0');
    fs.writeFileSync(path.join(root,'recovery-passed'),'PASS');
    await wait(path.join(root,'observations.json'));
    const observations=JSON.parse(fs.readFileSync(path.join(root,'observations.json'),'utf8'));
    const {mapObservation}=require('/app/src/installationAgent/backupBridge');
    const wire=observations.map((item,index)=>mapObservation(item,index+1));
    for(const item of wire){assert.equal(item.schema,'isyreport.backup-observation/v2');
      for(const secret of [root,fixture.identity.tenantId,'synthetic-transition-token','historical-input-0'])assert.equal(JSON.stringify(item).includes(secret),false);}
    fs.writeFileSync(path.join(root,'saas-observations.json'),JSON.stringify(wire),{mode:0o600});
    fs.writeFileSync(path.join(root,'smoke-consumer-result.json'),JSON.stringify({result:'PASS',paired_current_data:true,history_by_code:true,
      rendered_revision_00:true,isolated_renderer:true,tenant_offsite_recovery:true,core_saas_mapping:true}),{mode:0o600});
  }finally{await stop().catch(()=>{});if(recovered)await recovered.end();}
};
