# Archive and separate backups: implementation and findings memory

State: COMPLETE for local implementation and the qualified normal devbranch path,
2026-11-11. Production remains unchanged; no build, commit, push, deployment or
customer activation was performed. This is not release/provider qualification.

Production preparation is tracked in
[Profilectric's owning rollout plan](../../isyreport-core/deployment/targets/profilectric/backup/IMPLEMENTATION_PLAN.md).
The user now requires archive activation with the next IsyReport delivery and
prioritizes new documents. IsyReport must select the feature; other reusable
container consumers remain backup-only unless configured otherwise.
The 2026-11-11 read-only inspection found production still on v1, without the
new sockets/volumes/source selection and with SaaS130/131 pending. This does
not change the local functional PASS or claim customer activation.

Packaging preparation found and fixed a real release defect: the runtime
Dockerfile COPY referenced the archive Compose companion absent from the build
stage. The existing container-runtime sector now detects the missing input;
its reproducer failed before staging the companion. The image build also runs
that small contract before pruning dev dependencies. Exact command:
`node --test tests/contract/container-runtime.test.mjs tests/integration/cli.test.mjs`
PASS9/9, exit0. Actual image build/export by digest remains UNVERIFIED until
the owning publication workflow runs; no production build was run locally.

Core now prepares the actual target bundle through its deployment-owned
`prepare-profilectric-archive-target.mjs`: separate jobs/current sources, private
archive/capture mounts, working-bucket manifest and v2 application health.
Profilectric declares archive mandatory and rejects the retained v1 selection
before mutation until real qualified image/current-source inputs are supplied.
Core managed source preflight PASS177/177 and the generated config passes this
service's actual v2 loader. A real socket probe caught/fixed the root-to-UID1000
group admission needed by capture. The owning production plan records exact
evidence and the still-pending publication, SaaS schema and source transition.
The publication workflow will now export both bundles from its exact published
digest in disposable containers; that workflow execution remains NOT RUN here.

Production preparation now also preserves current work. The user explicitly
rejects abandoning the20 OPEN reviews. Core's transfer retains active review
closure and drafts without history, copies verified working bytes to the new
bucket and preserves native review-generation request links. Real production
has160 generation requests (150 for COMMITTED and10 for OPEN candidates); new
Core migration301 converts completed replay anchors only under verified handoff.
The selected native ARCH-12 fixture with actual request FKs passes, including
dump-body and current-work loss mutations. The existing Core00/01 formal-release
fixture now also checks generation replay after handoff. Final managed evidence
and remaining real-data rehearsal are recorded in the owning rollout plan.
These source changes are not a production activation or a qualification of the
20 actual customer sessions. Original SQL/files must remain intact.

Authority: [extension contract](ARCHIVE_AND_SEPARATE_BACKUPS_CONTRACT.md),
[Core adoption](../../isyreport-core/docs/revision-system/ARCHIVE_BACKUP_EXTENSION_CONTRACT.md),
[service README](../README.md), [testing](../TESTING_CONTRACT.md).
The [previous execution record](archive/ARCHIVE_IMPLEMENTATION_RECORD_2026-11-10.md)
is preserved historical evidence, not an instruction to rerun or expand work.

## What is implemented and tested

- F01 / ARCH-01: default-off archive config; separate jobs/schedules/control,
  repositories/password references and config/export mounts. Backup-only needs
  none of the archive paths/secrets/API. Final smoke includes an archive-free
  encrypted backup/restore; earlier v1 CLI/config baseline PASS6/6.
- F02 / ARCH-02: readable local immutable archive outside production sources.
  Tenant packages/blobs, hashes, roots and idempotent commit have scoped proof;
  final smoke stores original00/01 and a separate tenant package.
- F03 / ARCH-03: complete atomic immutable save, missing-byte rejection and
  same-root retry without duplicate publication. Direct store/pin detector proves
  changed content cannot replace a committed identity; no committed-history
  delete API. Normal Core source transfer also retries the same package roots.
- F04 / ARCH-04: private bearer/client/tenant authorization, verified save/list/read
  and safe errors. Tenant B is denied tenant A's namespace in final smoke.
- F05 / ARCH-05: pin one committed root while new saves continue. The direct
  detector appends01 while00 is materialized, then verifies complete00 without
  partial/new01. Final paired restore verifies the captured complete closure.
- F06 / ARCH-06: real Core bounded SQL/object capture fence, exported source
  references, pg_dump/rclone capture and confirmed resume. Native concurrent
  mutation detector PASS; final composed recovery verifies matching DB/file hash.
  History row coverage is checked before migration omits it from current sources;
  the actual current dump contains no historical input marker and the archive
  contains no current business marker. Core release/finalization, permanent facts,
  working-body/file retirement and WorkOrder handoff retain their native proofs;
  final code lookup and real00 generation prove the archive consumer.
- F07 / ARCH-07: independent encrypted Revision Archive and Production Data jobs.
  Real separate repositories/read-data verification/cold restore; archive failure
  leaves production PASS and retry succeeds. Same existing target adapters.
- F08 / ARCH-08: `restore-pair` reads immutable repository metadata, selects a
  covering archive point, verifies source bytes and all package closures in new
  quarantine. Final smoke loses original DB/file containers and primary archive
  access, restores both and resolves all4 required roots.
- F09 / ARCH-09: optional bounded client/tenant request/status/result/TTL recovery;
  Core requests and retries transparently, with central pending/failure guidance.
  Native real recovery/expiry/isolation + ownership mutant PASS; final Core read
  recovers missing primary content from offsite without automatic promotion.
- F10 / ARCH-10: separate rotation/manual-forget guard preserves complete
  restore-tested coverage and every retained production requirement. Actual
  protection-bypass mutant detected. Final smoke rotates its obsolete point,
  then retrieves old history. Permanent primary history is not rotated.
- F11 / ARCH-11: safe jobs/protection/integrity/recovery/repair information reaches
  Core/SaaS, with metrics and friendly UI coverage. Final actual observations
  cross Core's mapper and SaaS PostgreSQL ingestion/rebuild; failure, retry,
  temporary recovery and explicit repair/clearance remain independently visible.
- F12 / ARCH-12: actual Core CLI prepares a separate empty current database from
  populated old history. Original SQL/MinIO and immutable guards are retained.
  Exact bigint/time/JSON/binary values and code lookup verified. A body-omission
  mutant really builds a wrong disposable target and the normal assertion catches
  it. Activation/source switch is a separate authorized operational action.

## Final composed smoke — PASS

`tests/integration/archiveCoreConsumer.test.mjs`, selected `ARCH-SMOKE current SQL`,
uses existing helpers/cached images and the devbranch isolated historic renderer.
One journey performs archive-free backup/restore, populated-history preparation,
real Core pause/root export, current PostgreSQL/MinIO capture, separate encrypted
backups, archive-target failure/retry, matching cold restore into new stores,
code lookup, real isolated PDF/DOCX generation of00, guarded point rotation,
tenant recovery and an explicit fixture-operator repair. That repair uses fresh
verified offsite bytes; user lookup never repairs primary content automatically.

Core sends four real observations through the public v2 mapper. A separate
SaaS native PostgreSQL case consumes those exact bytes and proves job status,
repair attention, clearing and replay/rebuild. Payload SHA256:
`9a166cc13ef8ada6f1be2a925745990f078de704153249c9a50d1c94e217ee4c`.
This tests product behavior with synthetic data, not real-provider customer
signing, browser qualification, production capacity or deployment.

Authoritative artifacts (service repository):

- `tmp/archive-slices/final-smoke/qualification.json`: composed normal-path PASS.
- `tmp/archive-slices/final-smoke/result.json`: backup/Core smoke PASS1/1, no skips,
  85.2s; native log `final-smoke-operation-fixed.log`.
- `tmp/archive-slices/final-smoke/saas-observations.json`: actual mapped payloads.
- `tmp/archive-slices/final-smoke/{old-document.pdf,old-document.docx}`: actual00.
- `tmp/archive-slices/final-smoke-saas-projection.log`: selected native SaaS case
  PASS1,12 deselected; four actual observations/rebuild/clearing PASS,1.14s.
- `tmp/archive-slices/final-smoke-saas-types.log`: API/web typecheck exit0.
- `tmp/archive-slices/final-archive-store-pin.log`: direct ARCH-02/03/05 PASS3/3,
  no skips. Core `tmp/archive-slices/final-operation-id-result.json`: PASS40/40, cleanup PASS;
  run `graph-20261111T062618Z-618719-shard-backend-core.backend-unit.scheduled-27bc7f76`.

## Findings and cleanup

Removed the interrupted migration300 placeholder path and preserved originals
in Core `tmp/archive-slices/previous-unfinished/`; reviewed300 then received real
schema/forecast/native qualification. Old4330-line diary is archived above.
No unrelated user work, data, Git refs or production state was discarded.

The composed run found a real bridge defect: local operation IDs contain native
uppercase timestamp text, while public job IDs use a different wire format.
Core now uses the existing receipt UUID derivation for job status and command
results too. The exact native-ID reproducer went RED, then PASS40/40; final
actual observations and SaaS ingest pass. No protocol relaxation/migration.

Earlier implementation fixes qualified in their slices: source capture consistency,
linked frozen-job retirement, matching restore/rotation, tenant recovery/coverage
witness, explicit legacy catalog construction and native PG connection handling.
Their retained logs include `core-real-capture-qualified.log`,
`paired-recovery-rotation-qualified.log`, `paired-recovery-baseline.log`,
`tenant-recovery-qualified.log`, `tenant-recovery-saas-{metrics,projection}.log`,
`source-transfer-mutation-qualified.log`; Core `source-transfer-core-result.json`
PASS53/53 and earlier `review-job-{unit,native}-result.json` PASS67/67 +4/4.

Smoke setup failures are retained separately: heartbeat publication timing,
PostgreSQL temporary-server readiness and lost helper diagnostics. The detector
now waits for actual heartbeat/TCP readiness and retains its owned helper until
cleanup. These were fixture fixes, not changed product guarantees. Test-only
DB/MinIO/helper containers and SaaS PostgreSQL were removed; no shared pruning.

## Exact final validation commands

Service root, existing compiled development source (no image/production build):

```bash
node --test tests/integration/archive.test.mjs
ISY_CAPTURE_TOOL_IMAGE=isy-backup-agent:isydocs-dev-current ISY_CORE_CONSUMER_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_CORE_SOURCE_ROOT=/home/admin/isyreport/isyreport-core node --test --test-name-pattern='ARCH-SMOKE current SQL' tests/integration/archiveCoreConsumer.test.mjs
```

Core root, same env for plan/run:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET=tests/installationAgent/payloadFixtures.test.js ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET=tests/installationAgent/payloadFixtures.test.js ./test.sh run --suite backend_unit
node --test --test-name-pattern='separate archive backup extension' tools/agent/brief.test.mjs
node tools/agent/check-navigation.mjs
```

SaaS root, cached read-only source/dependencies and disposable migrated PG:

```bash
docker run --rm --network devbranch_app-network --mount type=bind,src=/home/admin/isyreport/saas-isyreport,dst=/workspace,readonly --mount type=volume,src=saas-isyreport-private_node_modules,dst=/workspace/node_modules,readonly --mount type=bind,src=/home/admin/isyreport/isy-backup-service/tmp/archive-slices/final-smoke/saas-observations.json,dst=/smoke/saas-observations.json,readonly -w /workspace --env TEST_DATABASE_URL=postgresql://postgres@saas-archive-final-smoke-20261111:5432/postgres --env ARCHIVE_SMOKE_OBSERVATIONS_FILE=/smoke/saas-observations.json node:22-slim node node_modules/vitest/vitest.mjs run --no-cache --configLoader runner services/api/src/modules/backups/service.test.ts -t 'ingests actual Core archive smoke' --reporter dot
docker run --rm --network none --mount type=bind,src=/home/admin/isyreport/saas-isyreport,dst=/workspace,readonly --mount type=volume,src=saas-isyreport-private_node_modules,dst=/workspace/node_modules,readonly -w /workspace node:22-slim npm run typecheck --workspaces --if-present
```

The SaaS test host above was `postgres:17.6-alpine`, trust auth, no published port,
on `devbranch_app-network`; actual migrations applied through131 before the case.
It has now been removed. Reproduction requires a new disposable equivalent host;
never redirect this command to the private/live SaaS database.

Task class: high_risk_surface (tenant recovery, retention, coordinated data
capture/transition). Focused checks exercise actual affected boundaries and the
composed normal path. No full standard gate: user requested scoped tests and no
release/push/deployment qualification. No known functional gap remains in this
qualified path. Customer adoption must configure the module explicitly, protect
keys/old recovery sources and qualify its actual provider before authorized
activation. Those operational steps were not performed or authorized here.

## Production-preparation follow-up — 2026-11-11

The Core Profilectric rollout plan owns production readiness and exact evidence:
`../isyreport-core/deployment/targets/profilectric/backup/IMPLEMENTATION_PLAN.md`.
A read-only actual customer copy now passes native transfer:173 document rows,
20 OPEN candidates and10 active generation requests preserved;76 revisions in
the archive;150 completed generation replay anchors. All84 non-deleted
documents retain their original review-admission outcome. Production unchanged.

Normal ARCH-12 now includes document-level reset/adoption command replay and a
completed legacy archive-worker FK. Mutations exercise actual dump omission:
retained history is detected and omitted current work rolls back native restore.
Core transfer streams large SQL, retires only verified completed old worker jobs
from the replacement, and normal review/reset/publication read admitted archive
references and original receipts. Archive-off behavior remains SQL-only.
The final composed rerun is recorded at Core
`tmp/archive-production-readiness/customer-final-transfer-and-smoke.log`: exit0,
PASS2/2, no skips,118.4s. Selected Core normal review/reset/reconciliation file
passes63/63. Private rehearsal services stopped; original customer data untouched.

Publication remains pending: no new image built/published, no production writes,
no final pinned target or exact-commit qualification. Review mixed user changes
before delivery; archive recovery/config currently imports the in-progress
Vaultwarden adapter, so an archive-only publication must explicitly resolve
that source dependency without silently absorbing unrelated monitoring work.

## History provider slices HP01/HP02, 2026-11-24

The full History implementation goal in Core authorizes these local provider
dependencies. HP01 adds per-tenant SQLite metadata lookup, bounded package
pages and exact committed blob ownership; selected manifests remain verified.
HP02 adds explicit client/tenant upload leases, separate durable ownership,
owned crash staging, bounded collection through the existing service loop and
physical usage inventory. The source/cleanup boundary is specified in
[F03](ARCHIVE_AND_SEPARATE_BACKUPS_CONTRACT.md#f03--safe-immutable-save).

Changed source: `src/archive/metadataIndex.ts`, `uploadOwnership.ts`, `store.ts`,
the existing private `server.ts` and `src/runtime/jobService.ts`. The existing
archive filesystem/API tests cover these changes. Pre-existing protection,
recovery, retention and deployment work in the dirty checkout was preserved;
task-start copies are under `/tmp/history-provider-baseline/`.

Classification: high-risk storage/collection boundary. Validation hypothesis:
manifest-derived paging must survive index loss without ordinary scans, while
expiry can remove only abandoned explicitly owned content. Tests retain shared
committed bytes, a live upload, held predecessor content and interrupted staging;
they check exact retry, actor/tenant access, pinned capture and the existing
job coordinator. No live archive or offsite provider was accessed.

Exact final commands, both exit 0:

```bash
./node_modules/.bin/tsc -p tsconfig.json
node --test --test-name-pattern='ARCH-0[2345]|History provider lookup|History upload collection|ARCH-01 one service schedules' tests/integration/archive.test.mjs tests/integration/archiveServer.test.mjs tests/integration/jobs.test.mjs
```

Native result: 8/8 PASS, no skipped/failed cases; temporary filesystem fixtures
and the coordinator fixture clean themselves in their existing finally owners.
Logs: `tmp/history-slices/provider-20261124/{compile,focused,index-red,upload-red}.log`.
The index and collection reproducers failed before their implementation.
`git diff --check` passed for the touched source/test paths. No broad suite was
needed: these detectors cover the affected storage/publication/collector and
direct coordinator boundary. This is focused local evidence, not a release,
production activation or composed Core consumer qualification.

Core must explicitly adopt the leased protocol for new result producers in
HS05. Existing unclassified predecessor uploads remain held; these slices do
not claim a complete cleanup of historical orphan content. Core's exact
milestone/source capture (HS04) is the next implementation entry. No commit,
push, image build or deployment was performed.

## Core lifecycle exact protection integration — 2026-11-19

Local implementation now exposes the exact-package protection query described
in F10. `archive/protection.ts` reuses
`operations/jobRetention.ts#readProtectedArchiveSnapshot` with normal retention
and forget, checks the requested encrypted pin/restore proof, then verifies all
permanent local package bytes directly. `archive/server.ts` applies the existing
bearer/tenant/audit boundary; `runtime/jobService.ts` supplies the configured
primary store. Temporary recovery quarantine cannot provide this local proof.
The response binds sorted package descriptors, tenant/target/type, current
configuration, immutable snapshot, pin and restore operation/time. No target
credential, provider path, new scheduler or repository is exposed.

Core's application client rejects local filesystem coverage as offsite proof
and validates the exact package digest. The lifecycle contract and rework plan
in Core own its remaining business retirement/witness and qualified-target
adoption. This port does not activate removal or qualify target independence.
Existing monitoring/credential work in this checkout was preserved.

Validation hypothesis: the existing normal archive protection/rotation case
must reject absent restore proof, uncovered roots, lost primary packages and a
gone remote snapshot, while preserving its actual cold recovery and protected-
point guarantees. It also records a newer failed verification of the same
snapshot, rejects the earlier PASS, and re-establishes readiness through its
actual cold restore. The shared selector honors the latest matching outcome per
exact point; another verified covering point can still qualify. The private
server case covers tenant authorization for the
new route. Exact focused commands:

```bash
node_modules/.bin/tsc -p tsconfig.json
ISY_CAPTURE_TOOL_IMAGE=isy-backup-agent:isydocs-dev-current node --test --test-name-pattern='ARCH-04 private|ARCH-08/10 paired' tests/integration/archiveServer.test.mjs tests/integration/archiveBackup.test.mjs
```

PASS: test-input compilation exit0; selected native tests2/2, no skips, exit0,
123.9s. Existing cached Restic tool image:
`sha256:fef0bec3cccd66d9f5a416ac7f7a730990b1fd608535ca31c1d9b24b7aa9b357`.
Real disposable encrypted repositories and the existing actual-forget mutant
were used; no new harness, dependency installation, image build or live target.
Core's managed client check passed1/1, cleanup PASS, with exact commands and
receipt at its rework plan's `R6 exact local/offsite protection port qualified`
entry (`graph-20261119T045527Z-2864030-shard-backend-core.backend-unit.scheduled-b59899e8`).
This is scoped local evidence, not image/provider/release qualification. The
Core lifecycle goal remains in progress; no commit, push or deployment occurred.

## Profilectric archive interface candidate, 2026-11-28

This candidate isolates leased uploads, indexed metadata reads and exact protected
archive coverage from the shared checkout. Tenant-purge, RecordCollector capture
options and the separate Vaultwarden recovery/watchdog project remain outside
this candidate. Existing backup-only/v2 behavior and immutable package authority
remain required. The initial shared-source native suite passed139/139 with8
explicit opt-in skips; actual Core adapter, paired capture and complete cold
render/recovery smoke passed separately. Those results do not qualify this
isolated candidate. Its canonical native suite now passed113/113 with6 explicit
opt-in skips (119 total), and the selected actual Core adapter/cold recovery,
ARCH-06 paired capture and complete ARCH-SMOKE passed3/3. The smoke retained
backup-only compatibility, source-loss, exact roots, native old-document render,
rotation, isolation and recovery/failure controls. Exact logs are
`backup-archive-only-native.tap` and `backup-archive-only-core-pair.tap` under
Core's `tmp/production-readiness-execution/20261128/`. Commands were
`ISY_CAPTURE_TOOL_IMAGE=<qualified-local-tool-image> npm test`, then
`ISY_CAPTURE_TOOL_IMAGE=<same-image> ISY_CORE_CONSUMER_IMAGE=<qualified-core-image> ISY_CORE_SOURCE_ROOT=<Core-checkout> node --test --test-name-pattern='ARCH-SMOKE|Core adapter survives|ARCH-06 real Core pause' tests/integration/archiveCoreConsumer.test.mjs`.
The tool/Core image identities and complete source patch are in the adjacent
candidate receipt. Production dependency audit reported zero advisories; package
and lock inputs are unchanged. Image publication, target upgrade and production
acceptance are separate gates.
