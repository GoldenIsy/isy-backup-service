'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DocumentArchiveApplicationClient } = require('/app/src/services/documentArchiveApplicationClient');
const { resolveDocumentArchiveRelease,listDocumentArchiveReleases } = require('/app/src/services/documentArchivePackageService');
const { appendDocumentArchiveReproductionReceipt,readDocumentArchiveReproductionReceipts } = require('/app/src/services/documentArchiveReproductionReceipt');
const { classifyDocumentRevisionReproductionEquivalence } = require('/app/src/services/documentRevisionReproductionService');
const { appendDocumentArchiveAccessReceipt,readDocumentArchiveAccessReceipts } = require('/app/src/services/documentArchiveAccessReceipt');
const { terminalReceiptId,appendDocumentArchiveTerminalReceipt,readDocumentArchiveTerminalReceipts } = require('/app/src/services/documentArchiveTerminalReceipt');

const { prepareDocumentArchiveAcceptance,appendDocumentArchiveAcceptanceReceipt,readDocumentArchiveAcceptanceReceipts,readDocumentArchiveAcceptanceArtifact } = require('/app/src/services/documentArchiveAcceptanceReceipt');
const { prepareDocumentArchiveManual,appendDocumentArchiveManualReceipt,readDocumentArchiveManualHistory,readDocumentArchiveManualArtifact } = require('/app/src/services/documentArchiveManualReceipt');
const {appendWorkOrderArchiveClosure,readWorkOrderArchiveClosure}=require('/app/src/services/documentArchiveWorkOrderClosure');
const signedCustomer = Buffer.from('synthetic-archive-customer-signed-pdf');

(async () => {
  const archive = new DocumentArchiveApplicationClient({ socketPath: '/run/core-archive/application.sock',tokenFile: '/run/core-archive/token' });
  const file = '/run/core-archive/revision-locators.json';
  if (process.argv[2] === 'write') {
    const fixture = require('/app/tests/fixtures/documentArchiveKernel').archiveKernelFixture();
    const importParameters={archive,snapshot:fixture,readBlob:async({contentHash})=>fixture.content.get(contentHash)};
    const imported=await require('/app/src/services/documentArchiveLegacyImport').importLegacyDocumentArchive(importParameters);
    assert.deepEqual(await require('/app/src/services/documentArchiveLegacyImport').importLegacyDocumentArchive(importParameters),imported);
    const references = [];
    for (const revision of fixture.records.document_revision) {
      const reference=imported.releases.find(item=>item.release.revisionId===revision.id).release;
      const profile = fixture.records.document_render_profile[0];
      const outputHash = 'sha256:'+crypto.createHash('sha256').update('regenerated-'+revision.revision_number).digest('hex');
      const fact = { schema: 'isyreport.archive-reproduction-receipt/v1',tenantId: reference.tenantId,documentId: reference.documentId,
        revisionId: reference.revisionId,revisionNumber: reference.revisionNumber,releaseRoot: reference.root,sourceRoot: reference.sourceRoot,
        blueprintId: revision.blueprint_id,blueprintRootHash: revision.blueprint_root_hash,reproductionId: fixture.uid(8200+revision.revision_number),
        commandId: fixture.uid(8300+revision.revision_number),requestDigest: 'sha256:'+'a'.repeat(64),queueJobId: fixture.uid(8400+revision.revision_number),
        requestedFormat: 'PDF',requestedBySubjectId: fixture.uid(8500),requestedAt: '2026-11-10T11:00:00.000Z',
        receiptId: fixture.uid(8600+revision.revision_number),startedAt: '2026-11-10T11:00:01.000Z',completedAt: '2026-11-10T11:01:00.000Z',
        outputHash,outputSizeBytes: '13',outputMediaType: 'application/pdf',equivalence: classifyDocumentRevisionReproductionEquivalence({
          requestedFormat: 'PDF',outputHash,approvedRenditionHash: revision.approved_rendition_hash }),
        renderProfileExecution: { schema: 'isyreport.render-profile-execution-evidence',version: 1,mode: 'ORIGINAL_SAFE_PROFILE',requestedFormat: 'PDF',
          originalProfile: { id: profile.id,hash: profile.profile_hash,admission: 'SAFE' },executedProfile: { id: profile.id,hash: profile.profile_hash,admission: 'SAFE' },
          expectedOutputHash: revision.approved_rendition_hash,qualification: null } };
      const saved = await appendDocumentArchiveReproductionReceipt({ archive,reference,fact });
      assert.deepEqual(await appendDocumentArchiveReproductionReceipt({ archive,reference,fact }),saved);
      const accessFact = { schema: 'isyreport.archive-access-receipt/v1',sourceRoot: reference.sourceRoot,event: {
        id: fixture.uid(8700+revision.revision_number),tenant_id: reference.tenantId,document_id: reference.documentId,revision_id: reference.revisionId,
        actor_subject_id: fixture.uid(8500),action: 'REPRODUCTION_DELIVERY',purpose: 'DOCUMENT_REVISION_REPRODUCTION_DELIVERY',
        role_snapshot: ['tenant-admin'],resource_reference: fact.reproductionId,resource_content_hash: outputHash,
        occurred_at: '2026-11-10T11:02:00.000Z' } };
      const accessSaved = await appendDocumentArchiveAccessReceipt({ archive,reference,fact: accessFact });
      assert.deepEqual(await appendDocumentArchiveAccessReceipt({ archive,reference,fact: accessFact }),accessSaved);
      for (const kind of ['PUBLICATION','ACCEPTANCE']) {
        const terminal = { schema: 'isyreport.archive-terminal-receipt/v1',tenantId: reference.tenantId,documentId: reference.documentId,
          revisionId: reference.revisionId,sourceRoot: reference.sourceRoot,kind,acceptanceRequired: kind === 'PUBLICATION' ? true : null,
          occurredAt: kind === 'PUBLICATION' ? '2026-11-10T11:03:00.000Z' : '2026-11-10T11:04:00.000Z' };
        terminal.receiptId = terminalReceiptId(terminal);
        const saved = await appendDocumentArchiveTerminalReceipt({ archive,reference,fact: terminal });
        assert.deepEqual(await appendDocumentArchiveTerminalReceipt({ archive,reference,fact: terminal }),saved);
      }
      const signed = true;
      const event = { schema: 'isy.document-signature-decision',version: 3,eventId: 900+reference.revisionNumber,decision: signed ? 'SIGNED' : 'DECLINED',
        externalWorkOrderId: fixture.uid(8100),sourceDocumentId: reference.documentId,externalDocumentId: `workorder:${fixture.uid(8100)}:document:${reference.documentId}`,
        formalRevisionId: reference.revisionId,documentCode: fixture.identity.documentCode,revisionNumber: reference.revisionNumber,
        revisionNumberText: String(reference.revisionNumber).padStart(2,'0'),blueprintRootHash: revision.blueprint_root_hash,publishedRenditionHash: revision.approved_rendition_hash,
        sourceVersion: `formal:${reference.revisionId}:${revision.approved_rendition_hash.slice(7)}`,sourceRef: 'synthetic-source.pdf',sourceContentDigest: revision.approved_rendition_hash,
        providerConnectionId: 'synthetic-core-provider',decidedAt: '2026-11-10T11:04:00.000Z',reason: signed ? null : 'Synthetic customer correction',
        signer: signed ? { subjectId: 'synthetic-customer',displayName: 'Synthetic Customer',method: 'ACCOUNT_NAME',consentVersion: 'v1' } : null,
        artifact: signed ? { contentHash: 'sha256:'+crypto.createHash('sha256').update(signedCustomer).digest('hex'),mediaType: 'application/pdf',sizeBytes: signedCustomer.length } : null };
      if (reference.revisionNumber===0) {
        const hash='sha256:'+crypto.createHash('sha256').update(signedCustomer).digest('hex');
        const operation={ id: fixture.uid(8900),workorder_id: fixture.uid(8100),idempotency_key: fixture.uid(8901),request_fingerprint: hash,
          capture_kind: 'FULL_DOCUMENT_PDF',rotation_quarter_turns: 0,signer_display_name: 'Synthetic Manual Customer',signature_date: null,
          received_channel: 'PAPER',attested_by_subject_id: fixture.uid(8500),authority_snapshot: { source: 'authenticated-request',roles: ['worker'] },
          created_at: '2026-11-10T11:00:00.000Z',expires_at: '2026-11-11T11:00:00.000Z',
          source_identity: { schema: 'isyreport.manual-acceptance-source',version: 1,sourceAuthorityProfile: 'FORMAL_REVISION_V3',documentId: reference.documentId,
            formalRevisionId: reference.revisionId,revisionNumber: 0,documentVersion: 1,documentCode: fixture.identity.documentCode,
            blueprintRootHash: revision.blueprint_root_hash,sourceContentHash: revision.approved_rendition_hash,
            sourceVersion: `formal:${reference.revisionId}:${revision.approved_rendition_hash.slice(7)}`,sourceRef: `document-blob:${revision.approved_rendition_hash}` },
          raw_content_hash: hash,raw_media_type: 'application/pdf',raw_size_bytes: signedCustomer.length,raw_width: null,raw_height: null,
          prepared_content_hash: hash,prepared_size_bytes: signedCustomer.length,prepared_page_count: 1,assembly_receipt: null };
        const prepared=await prepareDocumentArchiveManual({ archive,reference,operation,raw: signedCustomer,artifact: signedCustomer });
        const fact={ schema: 'isyreport.archive-manual-receipt/v1',prepared,actorSubjectId: fixture.uid(8500),roleSnapshot: ['worker'],occurredAt: '2026-11-10T11:04:00.000Z' };
        const receipt=await appendDocumentArchiveManualReceipt({ archive,reference,fact });
        assert.deepEqual(await appendDocumentArchiveManualReceipt({ archive,reference,fact }),receipt);
      } else {
      const acceptancePrepared = await prepareDocumentArchiveAcceptance({ archive,reference,event,artifact: signed ? signedCustomer : null,
        authoritySnapshot: { source: 'ISYDOCS',providerConnectionId: event.providerConnectionId,receivedProtocolVersion: 3 } });
      const acceptance = { schema: 'isyreport.archive-acceptance-receipt/v1',prepared: acceptancePrepared,classification: 'CURRENT_APPLY',classificationReason: null,receivedAt: '2026-11-10T11:04:01.000Z' };
      const acceptanceSaved = await appendDocumentArchiveAcceptanceReceipt({ archive,reference,fact: acceptance });
      assert.deepEqual(await appendDocumentArchiveAcceptanceReceipt({ archive,reference,fact: acceptance }),acceptanceSaved);
      }
      references.push(reference);
    }
    const packages=[];let after=null;
    do {const page=await archive.listPackages({tenantId:fixture.identity.tenantId,documentId:fixture.identity.documentId,after,limit:100});
      packages.push(...page.packages.map(item=>({packageId:item.manifest.package_id,root:item.receipt.root,kind:item.manifest.metadata.kind})));after=page.next;
    }while(after!==null);
    const policy=fixture.records.document_revision_policy[0];
    const workOrder=await appendWorkOrderArchiveClosure({archive,closure:{schema:'isyreport.workorder-archive-closure/v1',
      tenantId:fixture.identity.tenantId,workOrderId:fixture.uid(8100),generationId:fixture.uid(8950),generationNumber:1,predecessor:null,
      requestedBySubjectId:fixture.uid(8500),requestedAt:'2026-11-10T11:05:00.000Z',
      policy:{policyId:policy.id,contentHash:policy.content_hash,document:policy.policy_document},
      members:[{documentId:fixture.identity.documentId,currentRevisionId:references[1].revisionId,releases:references,
        packages:packages.sort((a,b)=>a.packageId.localeCompare(b.packageId))}]}});
    fs.writeFileSync(file,JSON.stringify({revisions:references,workOrder}),{ mode: 0o600 });
    fixture.content.clear();fixture.records={};
  } else assert.equal(process.argv[2],'read');
  const locators=JSON.parse(fs.readFileSync(file,'utf8'));const references=locators.revisions;
  const workOrder=await readWorkOrderArchiveClosure({archive,reference:locators.workOrder});
  assert.equal(workOrder.closure.generationNumber,1);
  assert.deepEqual(workOrder.closure.members[0].releases.map(r=>r.revisionNumber),[0,1]);
  assert.equal(workOrder.closure.members[0].packages.length,16);
  assert.equal(references.length,2);
  const history = await listDocumentArchiveReleases({ archive,tenantId: references[0].tenantId,documentId: references[0].documentId });
  assert.deepEqual(history.map(item=>item.binding.revisionNumber),[0,1]);
  const old = await resolveDocumentArchiveRelease({ archive,reference: references[0] });
  assert.equal(old.revision.change_reason,'Reason 0');
  const entry = old.kernel.records.document_blueprint_entry.find(row=>row.blueprint_id===old.revision.blueprint_id && row.logical_path==='inputs/document.json');
  const blob = old.kernel.records.document_blob.find(row=>row.id===entry.blob_id);
  const bytes = await archive.readBlob(references[0].tenantId,blob.content_hash.slice(7));
  assert.deepEqual(JSON.parse(bytes),{ value: 'historical-input-0',revision: 0 });
  for (const reference of references) {
    const facts = await readDocumentArchiveReproductionReceipts({ archive,reference });
    assert.equal(facts.length,1);assert.equal(facts[0].requestedBySubjectId,'00000000-0000-4000-8000-000000002134');
    assert.equal(facts[0].revisionNumber,reference.revisionNumber);
    assert.equal(JSON.stringify(facts).includes('transientObject'),false);
    const events = await readDocumentArchiveAccessReceipts({ archive,reference });
    assert.equal(events.length,1);assert.equal(events[0].actor_subject_id,facts[0].requestedBySubjectId);
    assert.equal(events[0].resource_content_hash,facts[0].outputHash);
    assert.equal(events[0].occurred_at,'2026-11-10T11:02:00.000Z');
    const terminal = await readDocumentArchiveTerminalReceipts({ archive,reference });
    assert.equal(terminal.length,2);
    assert.deepEqual(terminal.map(fact => [fact.kind,fact.acceptanceRequired,fact.occurredAt]).sort(),[
      ['ACCEPTANCE',null,'2026-11-10T11:04:00.000Z'],['PUBLICATION',true,'2026-11-10T11:03:00.000Z']
    ]);
    assert.ok(terminal.every(fact => fact.sourceRoot === reference.sourceRoot && fact.receiptId === terminalReceiptId(fact)));
    if(reference.revisionNumber===0) {
      const client={ query: async()=>({ rows: [] }) };
      const acceptance=await readDocumentArchiveManualHistory({ client,archive,reference });assert.equal(acceptance.length,1);
      assert.equal(acceptance[0].evidence.origin,'MANUAL_UPLOAD');assert.equal(acceptance[0].evidence.signer_identity_state,'UPLOADER_ASSERTED');
      assert.equal(acceptance[0].evidence.provider_connection_id,null);assert.equal(acceptance[0].evidence.signer_display_name,'Synthetic Manual Customer');
      const delivered=await readDocumentArchiveManualArtifact({ client,archive,reference,evidenceId: acceptance[0].evidence.id });
      assert.deepEqual(delivered.bytes,signedCustomer);assert.equal(delivered.mediaType,'application/pdf');
      assert.deepEqual((await readDocumentArchiveManualArtifact({ client,archive,reference,evidenceId: acceptance[0].evidence.id,raw: true })).bytes,signedCustomer);
    } else {
      const acceptance=await readDocumentArchiveAcceptanceReceipts({ archive,reference });assert.equal(acceptance.length,1);
      assert.equal(acceptance[0].evidence.classification,'CURRENT_APPLY');assert.equal(acceptance[0].evidence.decision,'SIGNED');
      assert.equal(acceptance[0].evidence.reason,null);
      const delivered=await readDocumentArchiveAcceptanceArtifact({client:{query:async()=>({rows:[]})},archive,reference,evidenceId:acceptance[0].evidence.id});
      assert.deepEqual(delivered.bytes,signedCustomer);
    }



  }
  process.stdout.write(JSON.stringify({ result: 'PASS',revisions: history.length }));
})().catch(error => { process.stderr.write(String(error.code||error.message)+'\n');process.exitCode=1; });
