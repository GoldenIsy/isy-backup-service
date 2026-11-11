ARCHIVED — previous implementation record, preserved 2026-11-11.

Historical evidence only. The current implementation checklist is [here](../ARCHIVE_AND_SEPARATE_BACKUPS_IMPLEMENTATION_PLAN.md). Earlier PASS results qualify only their recorded inputs.

# Archive and separate backups: implementation slices

Status
- Date: 2026-11-10.
- State: IMPLEMENTING; local job execution/storage working in focused tests.
- Current cursor: **S03a/S03d — retained replay-data/job-body handoff; then coherent actual DB/file capture and covering recovery**;
  provider acceptance now passes focused69/69 (signed00, declined01, replay,
  mutation, retry/health and tenant scope). Source/publication/terminal proof
  preceded it. Obsolete selected working-review versions now have automatic physical handoff proof.
  Verified handoff of the twelve working-review SQL families now has native proof;
  new review blob writes now select explicit versioned/unlocked working storage;
  current business PDF/job ownership and old v1 history remain part of S03a/S03d qualification.
- Latest manual acceptance proof: component/native selection passed75 assertions;
  rendered lookup PASS29/29 and cold recovery PASS1/1 include typed manual
  returns. Final stable-input managed verdict is recorded below. Completed
  operation/staging retirement now has native worker proof PASS65/65 below;
  full native business/HTTP/browser qualification remains open.
- Latest physical working-file handoff: PASS59/59 Core and PASS3/3 real MinIO. The configured worker removes exact obsolete versions only after permanent archive readback, keeps a newly registered current owner, reports corruption/retry/health, and detects the ownership-check code mutant. No production bucket was changed. Earlier storage-admission/cold-recovery proof remains separately scoped below.
- Latest manual retirement proof: PASS65/65 with native SQL/archive worker, unchanged status and permanent readback, corrupted-archive denial and a code mutant that skips SQL erasure. Temporary MinIO removal uses a version-aware controlled port; activation IAM/real storage composition remain to qualify.
- Latest preparation monitoring proof: Core PASS120/120; SaaS baseline PASS64 UI /319 API (two unrelated skips), browser and isolated database/recovery checks. Safe latest-attempt failures survive restart and clear on success without inflating work counters.
- Latest delivery proof: direct admin retained-file/signature HTTP delivery,
  automatic audit, byte mutation and CORS PASS62/62; rendered React/default path
  PASS28/28. No extra raw-artifact purpose prompt remains. Composed browser/DB
  qualification remains open.
- Latest WorkOrder closure: PASS53/53 Core (signed00/01, replay, pending-signature denial, mutation/retry/health, later audit and two generations). Cold daemon/separate encrypted backups/recovery PASS1/1 with17 packages and a recovered WorkOrder manifest. Convenience visibility is implemented; provider copy-removal, covering offsite qualification and legacy WorkOrder adoption remain open.
- Latest cache ownership: archive-selected shared PDF alias creation/reuse is disabled (PASS270/270 including mutation/default behavior). Review/sign execution manifests now hand off with their PDFs (PASS58/58 Core,3/3 real MinIO,270/270 default; includes handoff-bypass mutation and safe retry/health). No new schema/config/build; retained replay inputs and old aliases remain separate.
- Latest per-job review-PDF cleanup: PASS84/84 Core, PASS3/3 real MinIO. Terminal/grace/current/active/hold deferral, corruption/retry/repair, ownership mutation, expired authorized reads and archive readback pass. Shared final PDF aliases, review manifests and retained replay-source ownership are not retired by that PDF-only slice; the later continuation below prevents new shared aliases and narrows DOCX to existing reproduction expiry.
- Latest local proof: real Core adapter → generic daemon → two encrypted Restic
  jobs → cold restore → fresh Core revision/receipt/WorkOrder read **PASS1/1** with17
  packages, including manual00/provider-signed01 evidence and exact signed customer bytes.
  Permanent
  regeneration/access receipts now have a shared durable worker, archive history
  and health; its earlier focused Core selection was **PASS73/73**. Verified expired
  regeneration request/result bodies now retire; their replicated queue payload
  becomes a scoped deletion marker. New access bodies no longer
  accumulate in the permanent SQL event table. This complements the separate
  native SQL/real-renderer checks; full combined activation smoke remains open.
- Latest command proof: generic jobs/control PASS13/13 (normal run/check/cancel,
  job-owned receipts), Core signed-command bridge PASS39/39 including wrong-job
  source mutation, SaaS required baseline PASS319 API /64 frontend with browser,
  migration/restore/restart checks. Durable verification display/attention and
  per-job verification/restore telemetry are implemented; full composed smoke
  is still open.
- Scope: implement the accepted architecture in six phases containing sixteen
  small slices. S01–S06 preserve the phase IDs in the existing contracts.
- Archive capability: optional and OFF by default; only explicit configuration
  activates it. Backup-only services such as IsyDocs retain their existing flow.
- This document owns execution order and per-slice findings. The
  [extension contract](ARCHIVE_AND_SEPARATE_BACKUPS_CONTRACT.md) owns F01–F12
  behavior and ARCH-01..12 acceptance; it is not replaced by this plan.

Parents: [service README](../README.md), [implementation contract](../IMPLEMENTATION_CONTRACT.md),
[testing contract](../TESTING_CONTRACT.md), and
[IsyReport adoption](../../isyreport-core/docs/revision-system/ARCHIVE_BACKUP_EXTENSION_CONTRACT.md).

## 1. What we are building

One reusable container retains normal backup operation and offers an optional,
configuration-enabled permanent readable local archive with a separate encrypted
offsite job. When archive is enabled, the two independent jobs are:

- **Production Data:** current business data/files and minimal archive references.
- **Revision Archive:** permanent revision content, tenant/document history,
  dependencies and the catalog needed to read it without the production database.

The repositories have different paths, passwords, schedules, retention and
results. Archiving does not wait for offsite availability; local preservation
and offsite protection have separate visible states. A production success must
not hide an archive failure. Existing v1 repositories and current customer
operation remain untouched until a separately authorized migration/cutover.
Consumers that do not enable archive have no archive job, volume, secret, API,
monitoring obligation or new source/schema migration. Mandatory archive backup
applies only after the archive feature is explicitly enabled.

## 2. Execution rules and dependencies

Implement the slices below in order. Each slice must leave a reviewable result,
run its small check and record the result before continuing. Add only checks
needed for its feature or named safety boundary; no exhaustive edge-case matrix,
new backup engine, one-runner-per-feature design or unrelated repair work.

Use existing sectors: service `src/config`, `src/domain`, `src/control`,
`src/operations`, `src/adapters`, `src/runtime`, `src/evidence`, `schemas`,
`tests/unit`, `tests/contract` and `tests/integration`. Core uses its existing
archive/release/read/recovery services, DB migration mechanism, managed tests
and Revision UI. New filenames below describe planned responsibilities, not
claims that those files or interfaces already exist.

All new behavior is selected explicitly by v2 configuration. V1 execution
retains its declared contract until migration. Do not add silent compatibility
fallback, an automatic second writer or a partial backup labelled complete.
S03a introduces the new source/schema model in isolated fixtures; S06a migrates
existing-layout data. For archive-enabled consumers, source separation must be
implemented before their new Production Data job is enabled. A whole old
database dump does not satisfy that split; backup-only consumers require no split.

The existing F/ARCH IDs are reused below. A detector may gain small cases over
several slices; its complete feature verdict requires all named assertions.
Write exact executable selectors into the slice record when tests exist, after
the owning repository's test-authoring discovery. No guessed future command
or currently passing runtime result is recorded in this plan.

## 3. Ordered slices

### S01a — Define the two jobs

Status: IMPLEMENTED / focused config tests PASS; activation/selection mutation
tests PASS. Dependency: accepted extension and consumer contracts.

Implement strict v2 configuration with archive omitted/false by default and
explicit `archive.enabled: true` for opt-in. Backup-only mode requires only its
normal job; archive-enabled mode requires `production-data` and `revision-archive`.
Give each its source selection, destination, schedule, restore/retention policy,
credentials and private staging/state identity. Bind the logical offsite paths
to `Production Data` and `Revision Archive`. Refuse overlap or ambiguous job
selection, including overlap with a retained legacy repository. Keep actual
deployment files and secrets unchanged.
Provide complete synthetic backup-only and archive-enabled example configs;
existing v1 examples/configuration remain valid without edits. Enabled archive
requires its inputs; disabled archive must not require paths, mounts or secrets.

Affected boundary: `config/backup-config.schema.json`, `src/config/load.ts`,
`src/domain/types.ts`, versioned job/config fixtures and config tests.

Small check: **ARCH-01, configuration cases** — accept two separate jobs;
reject one overlapping path and a missing job selection in multi-job mode. Accept
archive-omitted/false backup-only configs without any archive dependencies.
Done when: archive activates only by config and normal backup remains usable.

### S01b — Execute and report jobs independently

Status: local CLI/scheduler/control IMPLEMENTED / focused tests and status
mutation PASS. Core/SaaS v2 observation and receipt support is implemented locally;
job-aware signed SaaS commands now have focused implementation/proof (see the
2026-11-10 command entry below); the composed end-to-end smoke remains pending.
Depends on S01a.

Refactor the current coordinator to accept one explicit job. Make CLI, scheduler,
locks, journal, evidence and installation-agent command selection job-aware.
Keep expensive execution bounded/serialized initially; maintain separate
schedules and verdicts so a failed job does not suppress the other's next run.
Version the local control/observation protocol and update its consumers together.
Gate archive setup, listeners, capability advertisement and scheduling behind
the validated flag. Keep v1 backup-only command/status behavior unchanged.

Affected boundary: `src/operations/backup.ts`, `src/runtime/service.ts`,
`src/control`, `src/evidence`, `schemas/control`, CLI, and Core installation agent.

Small check: **ARCH-01, execution cases** — back up/restore two tiny generic
source sets to separate repositories; each contains only its own marker.
Also run the existing backup-only fixture without the new flag/resources and
prove unchanged backup/restore/status with no archive listener, job or alert.
Done when: one container runs both jobs and records two independent results.

### S02a — Add readable persistent local archive storage

Status: IMPLEMENTED / focused persistence and integrity check PASS.
Depends on S01a; use S01b's runtime framework.

Implement the archive adapter on a dedicated local volume: tenant/package
namespaces, ordinary readable content and a rebuildable index. Mount only that
new primary-data boundary writable; production source mounts stay read-only.
Keep source, archive, staging and recovery paths separate.
Create/mount/open this archive boundary only for archive-enabled configuration.

Affected boundary: new archive adapter sector, config/path admission, container
mount template and existing private runtime startup.

Small check: **ARCH-02** — save tiny content, restart against the same volume
and read identical bytes without cloud access or a Restic password.
Done when: the archive outlives its container and can serve local content.

### S02b — Save complete immutable packages safely

Status: IMPLEMENTED / focused complete-save, immutability and retry checks PASS;
focused commit mutation PASS (87.5%). Depends on S02a.

Freeze the generic manifest, required objects, tenant binding, hashes and commit
receipt. Stage and verify all content, durably publish one commit manifest,
and return an idempotent result. Only committed packages become visible. Share
unchanged bytes within the approved tenant scope; add no overwrite/purge path.

Affected boundary: archive adapter, private staging, commit/index publication,
package schemas and focused archive unit/integration tests.

Small check: **ARCH-03** — save twice and obtain one package; missing bytes or
changed content under the same identity cannot be committed.
Done when: successful save means a complete durable package, not a queued copy.

### S02c — List/read packages within the correct tenant

Status: private API and sanitized local telemetry IMPLEMENTED / standard-path
tenant/save/read/integrity tests PASS; tenant-boundary mutation PASS (66.67%).
Core formal release/reference protocol consumption is pending; operational
reporting consumption is implemented separately below. Depends on S02b.

Add the separate private application interface for save/list/read, authenticated
application/tenant scope, audit and verified byte reads. Requests use logical
IDs, not paths. Freeze prepare/commit/reconcile and current-head/reference
schemas with Core before writing its adapter; preserve the existing formal
numbering transaction. Keep the privileged operator socket separate.

Affected boundary: new archive application-interface sector, archive schemas,
application credential binding and Core adapter protocol specification.

Small check: **ARCH-04** — two tenants use the same document label; each can
list/read only its own package. A modified blob produces an integrity error.
Done when: an application can safely save and read one tenant's history.

### S03a — Separate production sources from archive history

Status: IN PROGRESS — portable document and WorkOrder kernels, private package
protocol, minimal production references and real isolated SQL/source-loss proof
implemented. New formal/late receipt ownership, working SQL/file and review PDF/
manifest handoff now have focused native proof. Retained replay/job bodies and
actual coherent production-source capture/exclusion remain open; old shared aliases
and customer history migration remain S06a.
Depends on S02c's frozen package/reference schemas.

Inventory Core revision/evidence/blob/catalog tables and objects. Define their
exact archive representation, minimal production references and new physical
source/schema split. Add file-backed schema changes and a complete archive
serialization/reader fixture. Resolve foreign keys and required governed/render
dependencies explicitly. This slice prepares the target model; it does not
migrate customer records or exclude tables from an old database dump.

Affected boundary: Core `backend/db` migration ownership, revision storage/domain
adapters and backup source definitions; service archive schema validation.

Small check: **ARCH-06/07, source-boundary cases** — independently read the
archive's 00/01 history without old production history tables; inspect a restored
production fixture to prove the unique historical marker is absent while
current work and minimal references survive. Real source restores are completed
in S03d/e; this slice is not a complete backup PASS.
Done when: each permanent field/object has one owner and the split is restorable.

### S03b — Connect formal release and history to the archive

Status: IN PROGRESS — existing read and formal-release entry points have explicit
archive adapters; approved-current SQL capture, durable source intents, producer
retry/finalization and aggregate health have focused proof. Explicit config now
connects approval dispatch, history reads and the composed worker. Empty-source
identity/current-head adoption and verified closed-review SQL handoff are implemented
with native FK/guard proof. Archive-backed retained business values and the
image-bearing HTTP detail repair now have focused source-loss/mutation proof.
Historic execution-source materialization now uses archive bytes and current
profile admission. Migration287 and the existing queue/completion/delivery owners
now have native source-root request/result proof. Permanent regeneration/access receipt append and verified SQL/output/manifest
retirement have focused proof. Archive-backed publication source/queue admission
now passes native00/01 and a wrong-hash mutation; terminal publication/acceptance
signals now have typed durable handoff and native allocator/unheaded completion
proof. Full customer/provider business evidence and headed transport/settlement
remain pending. The focused native archive case now
renders real PDF/DOCX through the isolated service and retrieves exact outputs
from real MinIO; the complete generic-service/worker/process smoke remains open.
Remaining source/file/job transfer, publication, raw archive delivery and other
detail consumers also remain pending. Depends on S03a and S02b/c.

Implement the Core archive adapter, preflight preservation before formal release,
short current-head/number transaction and durable archive-finalization work.
Expose pending preservation truthfully and reconcile the original identity.
Archive supplied reasons, code bindings, evidence and dependencies, with no
second number allocator or new formal package copied from a review blueprint.
Use the new backend resolver for UUID/code/revision history and reconstruction.
Keep v1 selected in existing environments; exercise v2 only in owned fixtures.

Affected boundary: Core `documentFormalReleaseService`, existing archive/blob/
blueprint adapters, publication evidence appenders, read/reproduction services
and their existing tests. Do not change review policy or tenant role ceilings.

Small check: **ARCH-03/04, Core consumer cases** — release 00, retry the same
intent and observe one number/root; release 01 and retrieve/reproduce 00 using
archive content after changing current business input. Pending finalization
cannot claim completed preservation or allocate a second release.
Done when: formal history is served from the archive through the real consumer.

### S03c — Capture a complete archive generation

Status: PARTIALLY IMPLEMENTED / focused generic capture and cold recovery proof
recorded below. The local manifest pin/materializer and typed current WorkOrder
closure work in their scoped journeys; complete coverage tied to an actual
coherent Core production capture remains to qualify. Depends on S03b.

Pin a committed archive root/watermark, capture its complete reachable content
and catalog, and exclude staging. New local commits remain possible and belong
to the next snapshot. Record coverage rather than relying on capture time.

Affected boundary: archive capture adapter, `src/operations/backup.ts`, manifests
and archive coverage receipts.

Small check: **ARCH-05** — append generation 2 while capturing generation 1;
the captured first generation is complete with no half-written second one.
Done when: archive backup has a stable self-contained input.

### S03d — Back up Production Data coherently

Status: PLANNED / NOT RUN. Depends on S03a/b and S01b.

Connect only the new production sources to that job. Implement the bounded
application consistency adapter and guaranteed write-resumption path in the
Docker-service/application integration. Release any write pause after capture,
before offsite upload. Include the production references' required archive roots.
Reuse encrypted Restic/rclone snapshots; do not reintroduce Jenkins scheduling.

Affected boundary: production source adapters, capture coordinator, Core bounded
application interface and production job configuration fixtures.

Small check: **ARCH-06** — restore a current row plus its file from a real
snapshot, with no archive marker; prove writes resume on capture failure too.
Done when: the production job provides a usable independently identified backup.

### S03e — Back up Revision Archive independently

Status: PARTIALLY IMPLEMENTED / generic independent encrypted archive backup and
cold restore work in focused normal-path tests. Required-root covering protection
against actual coherent Core production recovery points remains unqualified.
No live offsite deployment is claimed. Depends on S03c and S01b.

Connect pinned archive captures to the mandatory separate encrypted repository.
Store complete history/ownership/interpretation material and verify readback.
Record chunk reuse on the second generation. Keep local saves available during
offsite failure, with explicit pending protection and protected-watermark state.

Affected boundary: archive job, existing Restic/rclone targets, verification and
per-job evidence. Use disposable repositories, not current customer backup paths.

Small check: **ARCH-07** — restore two revisions without production data;
the production marker is absent and the wrong password cannot open the backup.
Done when: each job restores its own data from its own offsite repository.

### S04a — Restore both data sets and rebuild history

Status: PARTIALLY IMPLEMENTED / the real generic daemon/two encrypted repositories
cold-restore journey reads17 recovered packages through a fresh Core adapter,
including manual/provider-signed evidence and a WorkOrder closure. The production
fixture is synthetic current-marker/minimal references, not actual coherent
PostgreSQL/files capture. Covering recovery admission still depends on S03d/e.

Extend isolated restore/test selection with job identity and trusted archive
coverage. Rebuild the archive lookup index from manifests after losing its index
or the old production registry. Check that a selected archive snapshot contains
every root needed by the restored production snapshot; timestamps alone do not
establish that. Use the existing key-recovery/credential escrow boundary.

Affected boundary: `src/operations/restore.ts`, `restoreTest.ts`, archive index
reader and Core catalog/reproduction adapters; disaster-recovery procedure.

Small check: **ARCH-08** — restore into empty locations, rebuild history and
retrieve 00; one missing referenced root prevents a complete-recovery verdict.
Done when: a covering pair can recover the application and permanent history.

### S04b — Rotate backups without losing history

Status: PLANNED / NOT RUN. Depends on S04a's real restore proof.

Make retention/prune job-specific and preserve complete verified archive
coverage, retained production dependencies and applicable holds. Require an
explicit repository/job for maintenance. Never delete permanent local history
or operate on the other repository while pruning one job.

Affected boundary: `src/operations/retention.ts`, target adapter, coverage/restore
receipts and guarded maintenance commands.

Small check: **ARCH-10** — prune an obsolete archive snapshot after proving
its replacement; 00 remains locally and offsite, and production is unchanged.
Done when: rotation frees obsolete recovery points without removing history.

### S05a — Give users tenant-specific retrieval and recovery

Status: PARTIALLY IMPLEMENTED / normal authorized local archive history/detail,
regeneration and retained-file delivery have focused native/HTTP/rendered proof.
The offsite user recovery workflow remains unqualified. Depends on S04a and
S03b's consumer resolver.

Connect the existing authorized Revision UI to normal local archive reads.
Implement purpose-bound recovery request/status/result when local content is
unavailable: private quarantine, hash verification, tenant-bound access,
automatic expiry and cleanup. Show clear progress and errors; never expose
provider folders/credentials or overwrite live storage during a user request.

Affected boundary: service recovery interface, Core revision routes/recovery
services and existing frontend documentRevisions/Revision Settings surfaces.

Small check: **ARCH-09** — an authorized tenant retrieves its missing local
revision from a known backup through the visible flow; another tenant cannot
see it, and result expiry removes only temporary recovered bytes.
Done when: the user can retrieve history without understanding backup storage.

### S05b — Show separate health and protection results

Status: PARTIALLY IMPLEMENTED / focused status, error, receipt and command
checks recorded below. External-monitor and full composed qualification remain
open. Depends on S03d/e and S04a; integrate S05a status.

Publish local availability/integrity, both job freshness/results, protected
archive generation/backlog, restore age and retention failure. Extend versioned
installation-agent summaries and the owning external monitor coherently. Keep
silence detection outside the protected host and existing sanitized evidence.
Backup-only mode must produce no missing-archive alert or archive health gate.

Affected boundary: service runtime/evidence schemas, Core installation agent
and owning external-monitor integration. Do not assume Core deploys monitoring.

Small check: **ARCH-11** — production passes while archive backup fails;
the correct archive alert appears, then resolves once after a successful run.
The archive-disabled baseline remains healthy without archive observations.
Done when: a single green production result cannot conceal broken archive backup.

### S06a — Rehearse migration of existing history

Status: PLANNED / NOT RUN. Depends on all preceding slices.

Build a resumable file-backed conversion from the inventoried current layout
to the new archive and production source/schema model. Copy/verify before
switching readers/writers, capture the final delta under a controlled boundary
and record source/target identities and rollback state. Keep original data and
the combined repository intact outside the new production source selection.
Prepare the actual target runbook; execute only a disposable rehearsal here.
Qualify a distinct offsite v2 root for the two new repositories: the existing
Profilectric `isyreport-backup` folder is already a Restic repository, so the
new repositories must not be nested inside it while preserving the old one.
No existing provider folders or internal Restic files are moved by this plan.

Affected boundary: Core migration tooling and registry/blob maps, archive ingest,
deployment backup config templates and recovery/cutover runbook.

Small check: **ARCH-12** — migrate a tiny existing-layout 00/01 fixture,
interrupt/resume once, then read both revisions and restore both new backups.
Missing coverage prevents cutover; the old repository remains untouched.
Done when: existing identities/history survive a rehearsed reversible transition.

### S06b — Run the final normal-operation smoke

Status: PLANNED / NOT RUN. Depends on S06a and all named feature checks.

Run the composed journey below with the real service and Core adapter/renderer.
Record individual assertions, native and aggregate verdicts, retained evidence
and cleanup. Fix a demonstrated failure in its owning slice; do not repeatedly
run unchanged journeys or expand into unrelated provider/customer-signing flows.

Small check: **ARCH-SMOKE**. Done when: the complete normal journey succeeds and
all functional limitations are stated. This is local implementation completion,
not an automatic deployment, deletion, image-publication or production verdict.

## 4. Final smoke journey

Use two synthetic tenants and one current business row/file. Tenant A has a
document with revisions 00 and 01 and a shared image; tenant B has its own data.
Start with one backup-only config: run normal backup/restore with no archive
resources or required flag and confirm unchanged operation. Then use a separate
explicitly archive-enabled fixture for the archive journey below. Do not modify
an IsyDocs deployment or implicitly migrate the baseline fixture.

1. Save approved history locally through Core; open 00 from the archive.
2. Run both jobs into the separate disposable repositories and verify readback.
3. Inspect actual restores: no archive content in Production Data and no
   ordinary production payload in Revision Archive. Minimal references are allowed.
4. Set aside the original disposable production/archive stores. Restore a
   covering pair into empty locations and rebuild the archive lookup index.
5. Retrieve and reproduce 00 for tenant A without the original history tables.
   Tenant B cannot access that history or recovery result.
6. Verify the newer snapshot, rotate an obsolete archive recovery point and
   retrieve 00 again. Production repository contents remain unchanged.
7. Trigger one disposable archive-target failure; observe its failure while
   production remains successful, then one visible recovery transition.
8. Verify temporary recovery expiry and smoke-owned cleanup. Permanent fixture
   content is removed only with disposal of the explicitly owned test environment.

Do the once-per-target disposable pCloud backup/readback/restore qualification
before actual activation. Daily checks, migration dry run and customer cutover
use that environment's approved runbook and explicit authorization. No full
standard gate or repeated provider smoke is implied by every slice.

## 5. Execution cursor and findings memory

Current slice: **S03a retained replay-data/job-body handoff**, then **S03d actual
coherent Core database/files capture/exclusion**. The header and individual slice
statuses summarize the latest observed boundaries; the appended records retain
exact commands, source identities and failed/passing evidence. Generic archive
capture, separate encrypted backups/cold recovery and SaaS status/commands already
have focused proof, as recorded below. Their local fixtures do not establish
actual coherent production recovery or final composed qualification. Customer
migration, live offsite/deployment and the final smoke remain unclaimed. Older
v1 passing receipts remain v1 evidence.

Update the owning slice's status after each implementation/check. Append a
compact execution record here with:

- slice/feature ID, files and source identity;
- what works and what remains incomplete;
- exact selected command and observed result (including native/aggregate result);
- evidence path, cleanup result and any specific blocker;
- next slice or the owning repair required before continuing.

Use PASS / FAIL / BLOCKED / NOT RUN for checks; keep implementation and test
status separate. Do not list a feature as working merely because it is planned,
compiled or covered by a fake provider adapter. Carry actual failure evidence
forward and resume from this cursor rather than rediscovering the architecture.

### Planning record — 2026-11-10

Expanded the six contracted phases into sixteen implementation slices with
dependencies, owning source sectors, one focused detector per feature, clear
done conditions, migration rehearsal and final smoke. No new product scope or
retention/permission decision was introduced. The plan separates target-model
work in S03a from existing-data migration in S06a and gives Core release/history
integration its own S03b, before either new production capture or user recovery.
Migration preparation explicitly selects a non-overlapping v2 offsite root,
preserving the existing combined repository instead of nesting new ones inside
it. The two user-facing leaf paths remain Production Data and Revision Archive.
Documentation/navigation validation is recorded after execution; it is not a
runtime feature PASS.

Planning validation: task class `behavior_change` limited to navigation metadata
and the focused routing regression; no product runtime changed. Hypothesis:
the plan must be discoverable as execution guidance, never product authority,
and every ordered slice must have a dependency, small check and done condition.

From `isyreport-core`, these commands exited 0:

```bash
node tools/agent/check-navigation.mjs
node --test --test-name-pattern='separate archive backup extension' tools/agent/brief.test.mjs
git diff --check -- docs/revision-system/ARCHIVE_BACKUP_EXTENSION_CONTRACT.md docs/revision-system/ACTIVE_WORK.md docs/README.md docs/NAVIGATION.md docs/navigation/agent-routes.json tools/agent/brief.test.mjs
```

The focused regression passed 1/1 and verifies that both contracts are
authorities while the implementation plan is required reading/update memory,
not authority. From `isy-backup-service`, the following also exited 0:

```bash
git diff --check -- README.md IMPLEMENTATION_CONTRACT.md TESTING_CONTRACT.md docs/ARCHIVE_AND_SEPARATE_BACKUPS_CONTRACT.md docs/ARCHIVE_AND_SEPARATE_BACKUPS_IMPLEMENTATION_PLAN.md
```

A local Python structure/link inspection exited 0: sixteen ordered slices,
each initially NOT RUN with a check and done condition; all twelve ARCH
detectors plus ARCH-SMOKE referenced; all 23 local links across the plan and
two contracts resolve. No runtime test, container build, offsite operation or
standard gate was needed for this plan/navigation-only change. The first
implementation action remains S01a; all feature verdicts remain NOT RUN.

### Optional-feature clarification — 2026-11-10

The user explicitly requires archive as an extra feature of this reusable repo,
OFF by default and activated only by supplied configuration. Updated the service
contract, parent product/implementation/testing contracts, README and Core
consumer mapping. Core's planned successor explicitly opts in; IsyDocs and other
backup-only services keep existing v1 configs, paths, commands and operation.
Mandatory archive offsite protection applies only to consumers that enable it.

S01a now supplies backup-only and archive-enabled examples and validates the
flag; S01b gates archive resources/routes/jobs and verifies unchanged backup-only
operation. S02a creates archive storage only when enabled; S05b has no unused-
archive alert; ARCH-SMOKE first exercises the normal backup-only baseline before
a separate archive-enabled fixture. There are still twelve features and sixteen
slices, all runtime feature checks NOT RUN. No runtime schema, source, image,
provided deployment config, secret, schedule, service or data was changed.

Task class: `docs_only`. Validation hypothesis: conditional activation and
protection must be consistent across contracts/plan without imposing archive
requirements on backup-only consumers. Both scoped checks exited 0:

```bash
# isy-backup-service
git diff --check -- README.md BACKUP_SERVICE_CONTRACT.md IMPLEMENTATION_CONTRACT.md TESTING_CONTRACT.md docs/ARCHIVE_AND_SEPARATE_BACKUPS_CONTRACT.md docs/ARCHIVE_AND_SEPARATE_BACKUPS_IMPLEMENTATION_PLAN.md
# isyreport-core
git diff --check -- docs/revision-system/ARCHIVE_BACKUP_EXTENSION_CONTRACT.md
```

The local Python documentation inspection exited 0: default-off/explicit opt-in,
unchanged v1/backup-only baseline, conditional protection/monitoring, twelve
features, sixteen slices and 23 resolving local links. Navigation working sets
were unchanged. Runtime tests and the standard gate were unnecessary for this
documentation-only clarification; no backup-only runtime parity PASS is claimed.

### S01a execution — optional configuration and job isolation

Implemented `config/backup-jobs.schema.json`, `src/domain/jobTypes.ts`,
`src/config/jobs.ts` and the pure activation/selection boundary in
`src/config/jobSelection.ts`. Reused the existing v1 parser, secret admission
and canonical identity helpers without changing v1's returned configuration.
Added supplied backup-only/archive-enabled v2 examples. Existing Vaultwarden,
watchdog and status-token edits in the dirty checkout were preserved.

Small check first failed because the new job loader did not exist. After
implementation, `./node_modules/.bin/tsc -p tsconfig.json && node --test
tests/unit/config.test.mjs tests/unit/jobConfig.test.mjs` passed 10/10, exit 0.
The added exact-example admission case then passed; the final command
`node --test tests/unit/config.test.mjs tests/unit/jobConfig.test.mjs` passed
11/11, exit 0, retained in `tmp/archive-slices/S01a/tests.tap`.

Focused mutation command:
`./node_modules/.bin/stryker run --mutate src/config/jobSelection.ts --testFiles tests/unit/jobConfig.test.mjs --reporters clear-text,json`.
First run passed its configured threshold at 72.09% but exposed an untested
duplicate-job guard and unasserted diagnostic code/phase. Added that one direct
configuration assertion and checked the structured error contract. The second
run exited 0 at 100%: 43 killed, 0 survived/uncovered, 10 compile-invalid
mutants. Report: `tmp/archive-slices/S01a/mutation.json`; result summary:
`tmp/archive-slices/S01a/result.json`. That run covered the five activation/
selection cases; the later sixth supplied-example case is separately native-
tested. No broad mutation matrix or unchanged retry was run.

What works: v1 exact-result parity, v2 archive omitted/false with one normal
job, explicit archive opt-in requiring both jobs, separate repositories/
credentials/state and deterministic job selection. Config loading creates no
archive directories. What remains: CLI/coordinator dispatch, actual archive
save/read, offsite/recovery and SaaS overview. The new v2 loader is not yet the
runtime entry point. No live services, data, secrets, schedules or production
images changed. Classification: behavior_change in the backup-service repo;
focused tests bound this configuration slice, not full-system readiness.

SaaS reporting requirement from the user is part of S01b/S05b: preserve the
existing outbound installation-agent transport and sanitized event outbox.
The operator overview must separate production and archive job status,
archive enabled/not-enabled state, last successful protection, protected
generation/backlog, integrity, restore/recovery state and safe error codes.
No customer document bodies, filenames, storage credentials or raw provider
logs belong in SaaS telemetry. Per-feature errors must remain visible even
when production backup passes. Runtime/SaaS protocol and UI proof remain pending.

### Local S01b and S02a/b execution — separate jobs and permanent store

Added job-aware CLI dispatch, `src/operations/jobs.ts`,
`src/runtime/jobService.ts` and a separate v2 local control handler/schema.
Reused v1 capture/Restic/evidence services and socket hardening. The command
engine explicitly selects v1 or v2 admission and binds replay/cancellation to
the job. Existing v1 behavior is preserved; no silent protocol alias exists.
One v2 process serially schedules the two jobs, persists separate results,
publishes monotonic sanitized observations, serves job-bound commands/history,
and reports archive failure independently from production success. Health is
scheduler health rather than proof of fresh backup. Existing user edits in
the v1 runtime were preserved.

Commands and observed results:
- `./node_modules/.bin/tsc -p tsconfig.json && node --test tests/integration/jobs.test.mjs tests/unit/jobConfig.test.mjs`:
  exit 0, 9/9 at that stage (before the extra scheduler case).
- `./node_modules/.bin/tsc -p tsconfig.json && node --test tests/integration/jobs.test.mjs tests/integration/control-socket.test.mjs tests/contract/control-protocol.test.mjs tests/unit/jobConfig.test.mjs`:
  exit 0, 35/35. This is the direct existing control/protocol regression boundary,
  not a repository-wide gate. It predates later small v2-only handler additions.
- `./node_modules/.bin/tsc -p tsconfig.json && node --test tests/integration/jobs.test.mjs`:
  exit 0, 4/4 including actual spawned one-process scheduling, job-bound socket
  command/replay, sanitized job history, health and orderly shutdown.
- `./node_modules/.bin/tsc -p tsconfig.json && node --test --test-name-pattern='serve schedules a backup' tests/integration/service.test.mjs`:
  exit 0, 1/1 existing v1 scheduled-backup/control/health/shutdown journey.

Job-status mutation command:
`./node_modules/.bin/stryker run --mutate 'src/operations/jobs.ts:57-59' --testFiles tests/integration/jobs.test.mjs --reporters clear-text,json`.
Initial score 68.75% revealed missing direct assertions for normal pending and
backed-up status labels; added those to existing standard-path checks. Second
run exit 0, 93.75%: 15 killed, 0 survived, 1 uncovered (disabled label exercised
through a CLI child), 6 compile-invalid. Report:
`tmp/archive-slices/S01b/mutation.json`; first report retained separately. No
mutation harness expansion or further score-only run was justified.

Added `src/archive/store.ts` and the archive package schema. The archive stores
plain tenant-scoped content-addressed bytes, verifies reads, durably publishes
complete manifests without replacing a committed identity, and returns the
original receipt on exact retry. Listing derives from committed manifests.
The v2 service opens the store only when archive is explicitly enabled.
New ARCH-02 first failed on the absent store module; ARCH-03 first failed on
the absent commit method. After implementation,
`./node_modules/.bin/tsc -p tsconfig.json && node --test tests/integration/archive.test.mjs`
exited 0, 2/2. The preceding joint archive/jobs run also passed 5/5. Focused
commit mutation subsequently passed; see S02b/S02c execution below.

Limits: job adapter tests use the existing synthetic Restic executable; they
prove coordinator/control isolation, not encryption or physical provider
restore. Archive persistence/hash/commit tests use real local filesystem bytes.
At that checkpoint, real Restic snapshots, pinned capture, Core release/schema
separation and SaaS ingestion/UI were pending; later reporting work is below. No live operation or production build ran.

### S02b/S02c execution — private tenant API and operational diagnostics

Commit-gate mutation command:
`./node_modules/.bin/stryker run --mutate 'src/archive/store.ts:118-121' --testFiles tests/integration/archive.test.mjs --reporters clear-text,json`.
Exit 0, 87.5%: 7 killed, one surviving empty human-message mutant; no uncovered
or invalid mutants. The typed conflict code and immutable-content/retry behavior
are asserted. No score-only rerun or diagnostic-message test expansion was
needed. Report: `tmp/archive-slices/S02b/mutation.json`.

Implemented `src/archive/server.ts`: a private Unix application socket, scoped
client tokens, tenant-bound blob upload, package commit, bounded history listing
and verified package/blob reads. Disabled archive creates no application server.
Requests use logical IDs; no provider path, shell or backup credential API exists.
Only content belonging to a committed package can be read through the API.
Access/audit is durable before an acknowledged response. Structured errors carry
safe codes and correlation IDs, not raw content or provider logs.

Implemented `src/archive/telemetry.ts`: persistent archive counters/availability,
integrity failure and last-error diagnostics, plus sanitized local operation
events. Local permanent audit preserves actor/tenant context; transport events
omit tenant/document/package IDs, filenames, content and credentials. The v2
observation includes local archive status independently of the two job results;
a local integrity failure cannot be concealed by passing backup jobs. SaaS
transport/ingestion/UI was not part of that local evidence checkpoint; see the
subsequent reporting checkpoint below.

`./node_modules/.bin/tsc -p tsconfig.json && node --test tests/integration/archiveServer.test.mjs tests/integration/archive.test.mjs tests/integration/jobs.test.mjs`:
exit 0, 7/7 after telemetry assertions. The API fixture uploads and commits for
two tenants, lists/reads the right tenant, rejects cross-tenant access, verifies
bytes and reports a deliberately damaged disposable blob. It checks exact
operational counts/correlation and that sanitized event files contain neither
tenant/document IDs nor the synthetic credential. The actual spawned service
still schedules both jobs, exposes job-bound control and shuts down cleanly.

Tenant-boundary mutation:
`./node_modules/.bin/stryker run --mutate 'src/archive/server.ts:56-56' --testFiles tests/integration/archiveServer.test.mjs --reporters clear-text,json`
exited 0, 66.67%: 4 killed, 2 survived (request draining and error response
object), 1 compile-invalid. The authorization-bypass mutations were killed.
Added the exact forbidden error-code assertion to the existing fixture afterward;
no score-only rerun. Report: `tmp/archive-slices/S02c/mutation.json`. No broad fuzz,
provider outage matrix, production image build or live/customer mutation ran.


### S01b / S05b reporting foundation — 2026-11-10

Local/public v2 observation and receipt schemas are pinned by upstream manifests;
v1 schemas remain unchanged. Core vendors the exact schemas, explicitly opts in
using `ISY_INSTALLATION_AGENT_BACKUP_PROTOCOL_VERSION=2`, maps the safe archive
status, and queues job-bound receipts with independent durable cursors. An
explicit outbox state migration preserves existing v1 evidence and sequences.
The existing authenticated device transport sends and acknowledges both protocol
versions. V2 receipt paging uses the service's normal 25-item bound.

SaaS migration 130 adds separate rebuildable job/archive projections, preserving
terminal receipt proof when periodic observations arrive. The existing backup
detail shows each job and local archive availability/integrity, counters, last
save and safe error/correlation/owner. Prometheus exposes archive state/errors
and per-job receipt time; disabled archives emit no archive metric samples.
No document/tenant IDs, content, provider paths or credentials enter this flow.
Core release/history source split is still NOT implemented. Job-aware SaaS
mutation commands and user recovery UI remain pending; v2 does not advertise
v1 mutation capabilities. This is operational reporting support, not archive
adoption or final pipeline qualification.

Observed checks:
- Backup service `node --test tests/contract/control-protocol.test.mjs`: exit 0,
  19/19 including new pinned v2 examples and rejection of private path fields.
- Backup service `./node_modules/.bin/tsc -p tsconfig.json && node --test tests/integration/jobs.test.mjs tests/integration/archiveServer.test.mjs`:
  exit 0, 5/5, real spawned service schema validation and archive API/diagnostics.
- Core managed two-file selection:
  `ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/installationAgent/payloadFixtures.test.js tests/installationAgent/main.test.js' ./test.sh run --suite backend_unit`:
  exit 0, 46/46; cleanup PASS. Artifact:
  `../isyreport-core/tmp/test-evidence/runs/graph-20261110T104120Z-1379868-shard-backend-core.backend-unit.scheduled-c0da2297/summary.json`.
  Initial default-image run failed before tests because the configured latest
  image was absent; retained evidence `graph-20261110T103959Z-1339406-shard-backend-core.backend-unit.scheduled-e0e57af4`.
  Explicitly selecting the existing local test image resolved that environment
  blocker without building or pulling. A later receipt-page-default adjustment
  needs its final managed result recorded before claiming exact-input PASS.
- SaaS checks run in disposable Node 22 containers with source and existing
  `saas-isyreport_node_modules` mounted read-only; web uses a private tmpfs for
  Vite output. `npm run typecheck`: exit 0 for both packages.
- SaaS `vitest run src/modules/backups/protocolFixtures.test.ts`: 21/21 PASS.
- SaaS `vitest run src/modules/backups/service.test.ts`: 10/10 PASS against a
  task-owned PostgreSQL 17.6 tmpfs database after the standard migration runner
  applied migration 130. Tests cover independent status/proof, exact retry,
  installation scope and event replay. The disposable DB was removed afterward.
- SaaS web `vitest run src/features/backups/BackupProtectionPage.test.tsx`:
  5/5 PASS including archive failure beside production success and disabled mode.
- SaaS `vitest run src/app.test.ts src/modules/backups/protocolFixtures.test.ts`:
  64/64 PASS including safe Prometheus output. `scripts/check-baseline.sh` is
  running under its unique disposable project; record the result below.

The SaaS baseline owns disposable production-build fixtures under its policy;
no Core frontend production build, image publication, deployment, customer
configuration, offsite repository or live service was changed. Final composed
archive/recovery smoke and physical encrypted Restic proof are still pending.


Reporting checkpoint completed:
- Final Core managed two-file run after the v2 receipt-page adjustment: exit 0,
  46/46, cleanup PASS, no resource leaks. Artifact:
  `../isyreport-core/tmp/test-evidence/runs/graph-20261110T104305Z-1434115-shard-backend-core.backend-unit.scheduled-9e7acc26/summary.json`.
- SaaS `scripts/check-baseline.sh`: exit 0, `SaaS-IsyReport baseline gate passed.`
  Log: `../saas-isyreport/tmp/archive-slices/S05b/saas-baseline.log`.
  The gate built only its disposable fixtures, ran package/type checks, browser
  and database/migration tests, and removed its own project/volumes. Existing
  private/live projects were not used or restarted.
- Generic capture/restore groundwork may proceed while Core's source/history
  mapping is implemented. It does not satisfy the Core-dependent S03c/e exits
  until their consumer and final composed tests pass.


### S03c/S03e generic capture and encrypted restore foundation

Added `src/archive/capture.ts`: a deterministic package-root pin freezes the
committed manifest set. A private asynchronous capture copies only that set's
verified reachable bytes and selected append-only audit files; temporary uploads
and later commits are excluded. Existing manifests/receipts are preserved for
index reconstruction. The application socket can process saves between async
copies. Revision Archive job execution now uses this fixed input, never a
moving recursive copy of the live archive. Temporary capture cleanup affects
only the invocation's private directory, never permanent content.

Archive protection is now tied to the exact captured package set. A normal-path
reproducer first FAILED because committing revision 01 after backing up 00 left
BACKED_UP visible. It now passes: the new commit shows OFFSITE_PENDING until a
matching successful backup. Production and archive failure remain independent.
No public schema change was needed; the existing protection/status enum carries
that truth through Core to SaaS.

Real encrypted engine proof used the production runtime's Restic version 0.14.0,
extracted into ignored test tooling from official image
`restic/restic@sha256:ed8b59fa99d63cd516786c106aa50cb9173fe8ff7fc8c44001811f94196a4393`.
Binary SHA-256: `8aebf2cdda7a99803017b58a0f87c7b683c238f972c231a4d63005b44403f3df`.
No host package installation or service-image build/publish was required.

Observed commands:
- `./node_modules/.bin/tsc -p tsconfig.json && ARCHIVE_TEST_RESTIC=/home/admin/isyreport/isy-backup-service/tmp/archive-slices/tools/restic node --test tests/integration/archiveBackup.test.mjs tests/integration/archive.test.mjs tests/integration/jobs.test.mjs`:
  exit 0, 9/9. Two independent real encrypted repositories initialize, snapshot,
  authenticate pack data and restore. Current production bytes survive without
  archive payloads; archive 00/01 and their bytes survive without production.
  The archive rejects the production repository password. Private capture staging
  is empty after success. This uses filesystem production markers; Core/Postgres
  source coherence and its history split are NOT proved by this generic fixture.
- The pin test subsequently interleaved a new commit during async materialization:
  `./node_modules/.bin/tsc -p tsconfig.json && node --test tests/integration/archive.test.mjs`:
  exit 0, 3/3. The first capture contains exactly generation 00; the live store
  retains both 00 and 01.
- `./node_modules/.bin/stryker run --mutate 'src/operations/jobs.ts:65-65' --testFiles tests/integration/jobs.test.mjs --reporters clear-text,json`:
  exit 0, 87.5%, seven killed, one survived (configuration binding predicate).
  Package-watermark bypass mutations were killed. No uncovered/invalid mutants.
  Report: `tmp/archive-slices/S03c/mutation.json`. No score-only edge-case expansion.

Remaining: Core source/history split and release/read adapter, coherent database
capture, archive-aware automatic restore qualification, safe rotation, user
recovery and final composed smoke. The generic proof does not complete these
Core-dependent slice exits. Freeze any further generic schema changes with their
consumers in the same slice.


### Normal-operation scheduler/restore reporting checkpoint

The v2 coordinator now evaluates each enabled restore-test policy after that
job's successful scheduled backup, using its own last restore receipt and
interval. The normal first backup runs a restore test immediately. The generic
restore-test engine validates the pinned archive's package set and complete
content closure in addition to the ordinary filesystem inventory. Failed
restore evidence contributes a visible finding without overwriting backup
success. Full verified local capture updates local integrity to VERIFIED;
archive request telemetry retains the latest persisted verification state.

The real-engine fixture now launches one actual `serve` child, waits for both
scheduled backups AND both scheduled restore proofs, shuts it down, then
independently restores and reads the snapshots. The first updated assertion
mistook the sanitized READ_DATA label for the engine's RESTIC_READ_DATA label;
only that assertion was corrected. Final focused command:
`ARCHIVE_TEST_RESTIC=/home/admin/isyreport/isy-backup-service/tmp/archive-slices/tools/restic node --test tests/integration/archiveBackup.test.mjs`:
exit 0, 1/1; scheduled proofs PASS for both jobs, clean shutdown, two independent
readable restores and password separation. The preceding owning regression run
`./node_modules/.bin/tsc -p tsconfig.json && ARCHIVE_TEST_RESTIC=/home/admin/isyreport/isy-backup-service/tmp/archive-slices/tools/restic node --test tests/integration/archiveBackup.test.mjs tests/integration/archive.test.mjs tests/integration/jobs.test.mjs tests/integration/archiveServer.test.mjs tests/integration/restore-test.test.mjs`
passed 12/12 before the fixture was switched from direct calls to the real
scheduler. The subsequent scheduler/jobs/old restore regression run passed 7
cases and found the one assertion issue above; no product regression was found.
Audit filenames are now frozen with the pin before copying; all final source
compiled. These are generic service proofs, not the final Core application smoke.

Core v1/v2 authenticated delivery now shares the existing standard-path test,
asserting the exact v2 batch bytes and DPoP acknowledgement behavior too.
`ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/installationAgent/payloadFixtures.test.js' ./test.sh run --suite backend_unit`:
exit 0, 38/38, cleanup PASS; artifact
`../isyreport-core/tmp/test-evidence/runs/graph-20261110T105332Z-1729575-shard-backend-core.backend-unit.scheduled-2fb4298c/summary.json`.
The later bridge loop indentation change is formatting only and passes
`node --check backend/src/installationAgent/backupBridge.js`.

SaaS job projections distinguish backup, restore-test and verification receipts.
A restore failure cannot replace the last backup proof. The operator view shows
the restore result separately. Migration 130 is new/unreleased in this task;
no previously deployed migration was edited by this task. The required baseline
is rerunning because this is a concrete additional reporting behavior; log
`../saas-isyreport/tmp/archive-slices/S05b/saas-baseline-final.log`.

Next authoritative slice remains S03a. Existing Core archive catalogs contain
revision/blueprint/blob links and governed dependencies, but their authoritative
release/review/signature/history rows still live in production PostgreSQL and
physical bytes in MinIO. Do NOT claim that selecting a filesystem-only production
fixture solves this; do NOT use guessed pg_dump table exclusions or move live
history. Implement the portable metadata/reference model and its Core consumer
before the configured v2 Production Data job is admitted for a real installation.


Final reporting checkpoint result: SaaS `scripts/check-baseline.sh` exited 0,
`SaaS-IsyReport baseline gate passed.` after the separate restore/verification
receipt changes. Log: `../saas-isyreport/tmp/archive-slices/S05b/saas-baseline-final.log`.
Both disposable SaaS baseline projects completed cleanup. The only repository
wide `git diff --check` finding in SaaS was a pre-existing blank line in the
user-owned migration 124; it was preserved. Scoped diff checks for this task's
Core/service changes passed. The task is high_risk_surface because it adds
storage, tenant scope and authenticated cross-system reporting; focused
boundary checks plus the owning SaaS baseline were selected, with no Core
standard gate or speculative edge-case suite.

No known failure remains in the tested generic save/read/capture/backup/restore
and operational reporting paths. That statement excludes the named unfinished
Core adoption, job-aware SaaS commands, rotation, user recovery, migration and
final composed smoke. The overall goal remains ACTIVE and is not complete.


### S03a continuation — typed portable metadata

Previous goal turn: PROGRESS (implemented service archive/backup/restore and
SaaS reporting with focused and real-engine evidence). This continuation starts
Core adoption. Inspection confirmed the old v1 archive catalog contains roots,
blob links and governed history, while reasons, approvals, signature transforms,
release facts and other typed records remain authoritative in PostgreSQL. Copying
that catalog alone cannot satisfy production loss or the new storage split.

Added an explicit versioned Core kernel schema preserving full column/type/
nullability/identity shapes for 35 document and selected governed-dependency
record families. Internal foreign keys are checked when the snapshot is read.
Tenant/document scope remains bound. WorkOrder-level export/closure metadata is
owned by its later WorkOrder package, not silently treated as document rows.
The migration-only snapshot adapter reads one REPEATABLE READ/SERIALIZABLE
snapshot under explicit tenant context, retains bigint identities as decimal
strings and never reads mutable current input_data. It writes nothing.

The separate private Core application client uses the archive application socket
and a private token file; it does not reuse the installation-agent control socket
or transport content into SaaS. It validates package roots, receipts, scope and
returned content hashes, and carries only typed codes/correlation diagnostics.
The private application client and protocol remain unselected by existing
runtimes. Local source now includes the expand-only migration below; no direct
live migration, customer archive change or formal writer cutover was performed.

Focused codec proof passed 6/6, then private socket/package proof passed 15/15,
and real PostgreSQL snapshot proof passed 16/16. The completed reference and
mutation fixture passed 20/20; the exact latest evidence and limitations are
recorded below. S03a remains in progress until the WorkOrder metadata owner and
source split are complete. Do not enable the v2 production job from these
foundations alone.

### S03a — production reference model and observed evidence

Implemented locally in Core:

- A closed portable document kernel preserving full typed rows for 35 historical
  relation families, reasons/review decisions, every reviewer signature, pinned
  templates/governed predecessor history and manifest identity/entry bindings.
  Permanent inputs/evidence/retained PDFs are uploaded; regenerable rendition
  output is not required merely because a registry row exists.
- The private Unix application client and SOURCE → RELEASE_BINDING protocol.
  SOURCE is prepared before a formal release and never counts as a formal number.
  The binding records the application's existing canonical command/number and
  exact source/blueprint/predecessor roots. Stable identities replay unchanged.
- Expand-only migration 283, its forecast/production-shape registrations and
  native generated delta in both executable Core schema contracts. The current
  head and minimal immutable release references are separate from history bodies.
  Pending finalization is a closed bounded reference/binding pair, not a kernel,
  reason or arbitrary JSON body; success clears it. Forced tenant RLS and immutable
  preserved identities protect the production references.
- `documentArchiveReferenceRepository.js`: short-transaction commit/replay/head
  serialization, claim/complete/retry primitives and required-root inventory.
  It accepts canonical facts and allocates no number. Archive network calls occur
  outside database transactions. Actual release/read consumers are not wired yet.

Normal-path proof uses separate task-owned source and production databases in the
managed isolated stack. The source snapshot contains original 00/01 reasons and
pinned template versions, excludes another tenant's blob and never reads mutable
current input_data. The fresh production fixture has current work and the new
reference tables, with no document_revision/document_blob history tables. Both
releases are prepared, committed, claimed, bound and finalized; retries preserve
numbers/roots; finalization clears the operational body; required roots match.
A non-superuser sees only its tenant's references. Archive reads remain possible
without original provider bytes. The new migration is applied twice and compared
with both supported schema states.

Three in-memory deliberate mutations run the same ordinary archive journey:
missing permanent uploads, changed formal package generation and treating SOURCE
as a formal release. All three are detected. This is a bounded mutation probe,
not a whole-Core mutation score. It creates no runner or dependency. The normal
source and each mutant have distinct expected outcomes.

Exact selected commands (Core cwd):

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js' ./test.sh run --suite backend_unit
tools/migration/check --changed-files-file tmp/archive-slices/S03a/migration-paths.txt --json
```

Observed latest managed result: **PASS 20/20, cleanup PASS**. Authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T114445Z-3167438-shard-backend-core.backend-unit.scheduled-26b1e3be/summary.json`.
Complete execution result:
`isyreport-core/tmp/archive-slices/S03a/mutation-result-2.json`.
Migration authoring check: **exit 0, no findings**, selecting the exact archive
service fixture and `document-archive-production-references-v1` query pack.
Native schema generation used a task-owned networkless tmpfs PostgreSQL16 and
existing backend test image; it produced
`isyreport-core/tmp/archive-slices/S03a/reference-schema.json` and removed its
container. No production build or live database access was used.

Retained intermediate results: the first codec run exposed duplicate synthetic
content identities in the fixture (fixed by content dedup); the first new SQL
reference run tried to read host ops files absent from the backend mount (removed
that fixture dependency; metadata has its own owning check); the first mutation
run passed the fixture wrapper instead of the closed kernel to the blob selector
(fixed the assertion input). Failures and their logs remain under the managed
run IDs and `tmp/archive-slices/S03a/`; no unchanged failure was force-rerun.

**Remaining work at that checkpoint (later progress follows):** the WorkOrder generation/member/protection/export/
convenience receipts still need a complete portable owner and dependency closure.
The new model is not the current application authority: real review/release,
lookup/reproduction, current-only physical sources, production capture and
customer data migration remain pending in S03a/b/d and S06a. This fixture proves
the target separation mechanics; it is not a production dump/restore or full
application smoke. SaaS v2 job/archive telemetry from the earlier slices remains
implemented; finalization pending/error integration belongs with the real Core
worker/consumer adoption. Next: finish WorkOrder metadata/source ownership, then
connect the actual formal release and read consumers without changing v1 defaults.

### S03a/S03b continuation — WorkOrder closure, consumer reads and finalization

Previous goal turn: PROGRESS — typed document source/production references and
20/20 focused checks with three detected mutations. This turn added the separate
WorkOrder owner and began consuming the target model through actual Core read
service entry points and finalization work. No live activation was performed.

Implemented and observed:

- `documentArchiveWorkOrderKernel.v1.schema.json` plus its reader/package adapter
  preserve eight typed relation families: generation, expected/member closure,
  protection receipts, IsyDocs convenience/removal receipts, portable export
  receipts and policy history. Verified WorkOrder manifest bytes are checked
  against their original identity/policy/member facts. Every referenced document
  resolves to its exact canonical archive binding and old catalog/corpus hash.
  SQL capture uses tenant-bound REPEATABLE READ and excludes other tenants.
  The test drops its source database and clears original manifest access, then
  reads the WorkOrder receipts/large decimal identities through the archive.
- The first WorkOrder SQL comparison found a real deterministic-serialization
  issue: timestamptz JSON depends on session time zone/format. Both document and
  WorkOrder SQL readers now emit UTC with all six PostgreSQL fractional digits.
  Original metadata strings/evidence bytes are otherwise preserved. The passing
  WorkOrder capture runs under Europe/Berlin and matches the UTC expected kernel.
- `resolveDocumentArchiveRelease` resolves a minimal production release reference
  through verified source and binding packages with no history SQL. The existing
  `readDocumentRevisionHistory`/`readDocumentRevisionProvenance` accept an explicit
  archive client and use `documentArchiveReadService.js`; the established response
  projector and lookup identity/number parsing are shared. The real production
  fixture has no document_revision/document_blob history tables yet returns old
  00 reasons, reviewer decisions, the original input hash and template version1
  after 01. Pending finalization is visible. Old combined-backup receipts never
  become new archive-job protection proof. Default v1 calls remain unchanged.
- `documentArchiveReleaseWorker.js` implements claim → archive append → finalize,
  with SQL transactions ended before archive I/O. An injected archive commit failure
  persists RETRY_WAIT and a safe code; the same command is retried successfully
  and retains its number/root. Finalization clears the bounded operational body.
  Aggregate health moves DEGRADED → READY and contains counts/times/codes only.
  Import starts no worker; actual Core release/runtime startup is still pending.

Focused Core commands used the same explicit backend image and managed suite as
above. The final selection and commands were:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/installationAgent/main.test.js tests/installationAgent/payloadFixtures.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/installationAgent/main.test.js tests/installationAgent/payloadFixtures.test.js' ./test.sh run --suite backend_unit
```

Final observed result: **PASS 78/78**, including the three bounded mutation probes
and unchanged v1 backup/read tests. Authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T120816Z-3810682-shard-backend-core.backend-unit.scheduled-f35e9bce/summary.json`.
Full result: `isyreport-core/tmp/archive-slices/S03a/status-result.json`.
Intermediate coherent results: WorkOrder **21/21**, archive reader **30/30**,
finalization worker **30/30**. The retained first WorkOrder red result is
`graph-20261110T115024Z-3322634-shard-backend-core.backend-unit.scheduled-c26d0272`;
its timezone/format root mismatch was diagnosed before changing the reader.

These are real Core/SQL consumer checks against an independently implemented
private Unix archive API fixture. The generic archive store and real Restic
pipeline have separate prior evidence. This is not the final composed production
capture/archive/application restore smoke, and no customer storage is selected.

### S05 continuation — application preservation status reaches SaaS

Added optional, closed public-v2 `application_archive`, owned by the Core
installation agent rather than the generic backup service. The Core opt-in
`ISY_INSTALLATION_AGENT_ARCHIVE_FINALIZATION_STATUS=true` requires a configured
v2 bridge, full Core runtime/DB access and migration283. Default/false creates no
Core DB dependency, including for the standalone backup-only image. The generic
backup container receives no Core database or SaaS credentials.

The provider exports pending/running/retrying/preserved counts, oldest pending
and safe code/time. It strips arbitrary provider fields/messages; failed reads
or a disabled configured archive yield UNAVAILABLE with null counts. V2 periodic
observation identities include the durable transport sequence, so Core state
can change while the backup-service sequence is constant. Same-health unsent
observations compact in the bounded outbox; receipts retain their identities,
critical priority and independent cursors. V1 identity/semantic behavior is kept.

SaaS public-v2 schemas/examples and manifest-pinned Core copies are synchronized.
Unreleased migration130 adds nullable application_status beside service-owned
archive status. Authenticated ingestion, independent installation scope,
immutable history, projection rebuild and later recovery from retries are tested.
The private detail shows counts/error separately from successful backup status;
fleet attention reasons include application retries/unavailability. Bounded
Prometheus state/stage gauges expose the same status, with no false zero gauges
for UNAVAILABLE. No tenant/document IDs, roots, raw bodies, messages, provider
paths or credentials leave Core through this field.

SaaS owning command: `scripts/check-baseline.sh` — **exit0 / PASS**. API tests:
316passed/2pre-existing skipped; frontend:62passed; type checks, unique disposable
migration/restore/restart, desktop/mobile and authorization browser journeys PASS.
Exact retained log:
`saas-isyreport/tmp/archive-slices/S05b/finalization-baseline.log`.
The unique project `saas-isyreport-baseline-3811322` completed its cleanup; no
private deployment, live migration or Core production build was run. Migration
130 is absent from the deployed-migration checksum registry and remains a local
unreleased extension. Source/adoption contracts and the Core agent README now
explain this explicit option and its limits.

**Next required work, keeping the original goal:** finish the S03a ownership
mapping for permanent publication/recovery receipts versus bounded operational
queues, then connect the real approved-current source/preflight to the existing
formal-release number/approval authority and select coherent archive reads/
reproduction at runtime. Do not enable only the reader while retaining a legacy
writer as a second history authority. Actual WorkOrder writers and later
acceptance/lifecycle appenders must use the archive too. S03d's coherent current-
only capture, coverage-aware rotation/recovery, existing-data migration and the
final composed normal-path smoke remain open. The active goal is not complete.


Lookup routing now emits the archive adoption authority for both existing and
archive-specific read services. The focused route assertion
`node --test --test-name-pattern='separate archive backup extension' tools/agent/brief.test.mjs`
passed1/1, and `node tools/agent/check-navigation.mjs` passed. The sector lookup
contract and human navigation now state the explicit adapter and unselected
runtime boundary. Scoped diff whitespace and Node syntax checks passed. No
full Core gate was required: selected checks cover the changed SQL/tenant,
read/worker, reporting and routing boundaries; release/deployment qualification
was not requested. The SaaS baseline ran because its repository requires it for
application/database changes, not to expand edge-case coverage.


### S03b continuation — actual formal-release entry point

Previous goal turn: PROGRESS — WorkOrder/read/finalization implementation,
78/78 focused Core checks and the SaaS finalization baseline passed. This turn
connected the separate archive path to `releaseFormalRevision`, rather than
accepting a manually declared release as the only consumer proof.

Implemented:

- Extracted the existing predicates into `documentFormalReleaseRules.js` and
  reused them from both storage branches: candidate/predecessor numbering,
  approved/ready attempt, reviewed generation hash, quorum/self-review checks,
  reviewer/output hashes and ordered distinct signature chain. Default SQL
  release and migration-baseline behavior remain covered by their existing tests.
- The explicit server-only `archivePrepared` branch validates receipt/root,
  kernel descriptor/hash, intent/scope and closed release selection. It locks
  current document/head, rechecks command idempotency after that lock, checks
  current-work version and current policy, and obtains the number from the shared
  formal authority. No archive I/O or formal historical body write occurs in that
  short transaction. Canonical command digests and the original identity replay.
- `release_selection` explicitly pins candidate/policy/current-work version and
  stable intent time for new approved-current sources. The SOURCE contains no
  formal row. A small RELEASE_BINDING confirms the actual identity/number; its
  original reason/review/policy/evidence facts decode from that frozen source.
  Historic decoding does not re-approve a release under current admission policy.
- `externalRevisionReferences` declares and verifies previous canonical archive
  roots, preserving predecessor closure without copying old formal bodies into
  the new source. Explicit null-selection legacy snapshots retain original typed
  rows; there is no missing-field inference or SQL fallback. The format remains
  pre-release/local-only; these refinements changed no deployed customer package.
- The policy's normal retained-approved-PDF option adds the exact terminal signed
  output to permanent closure, checking hash/size/media type. With retention off,
  ordinary output remains regenerable. WorkOrder closure and provenance decode
  new current-source bindings as well as explicit legacy imports.

Observed normal-path proof: a unique disposable production database has only
current document/policy plus the minimal archive heads/references; no historical
formal/blob tables. The existing formal entry point commits00 then01 from a
prepared reviewed source, retries each canonical command and returns the same
number/root, exposes pending preservation, retries an injected archive commit
failure and clears finalization payloads on success. Current input is changed
before01; lookup/provenance for00 still returns original reason, reviewer and
input/template version from the archive. Predecessor identity is an actual prior
archive binding, not a copied formal row. Another tenant cannot read the refs.
A separate normal policy scenario enables retained approved PDF, removes original
byte access and retrieves the exact approved output from the archive.

The fixture now distinguishes review-source bytes from signed output, uses the
real canonical policy builder and valid signature-mode/reviewer-chain fields.
It remains a metadata/byte fixture with synthetic content; it is not a real
PDF/DOCX rendering or end-user approval journey.

Exact selected Core commands:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js' ./test.sh run --suite backend_unit
```

Final **PASS43/43, cleanupPASS**, including the three bounded mutation probes.
Authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T123924Z-481172-shard-backend-core.backend-unit.scheduled-ad2869a8/summary.json`.
Full result: `isyreport-core/tmp/archive-slices/S03a/release-final-result.json`.
Earlier coherent results42/42 and43/43 established the new branch/retention path;
the final run follows the historical-projection/admission separation. Node syntax
and scoped whitespace checks passed. No new test runner/dependency, migration,
production build, image publication or live change was made. SaaS code/transport
was unchanged this turn, so its preceding passed baseline was not repeated.

**Next concrete work:** implement the real approved-current SQL capture and
bounded producer intent/worker that preserves source before invoking this
existing release branch. Then wire approval/publication and coherent runtime
selection; adapt real reproduction. The fixture currently supplies the reviewed
source, so it does not prove those producer/HTTP steps. Complete permanent
publication/recovery/later-evidence ownership as part of the archival append path.
S03d capture, coverage-aware rotation/recovery, S06a migration and final composed
smoke still remain. Existing environments continue on v1. Goal remains active.


### S03a/S03b continuation — current SQL capture and durable source queue

Task class: `high_risk_surface` because this extends tenant-scoped persistence
and the source-preservation/formal-release boundary. It remains local source
work with disposable PostgreSQL/private socket fixtures; no existing environment
was migrated, restarted or selected onto the new history authority.

Implemented:

- `documentArchiveCurrentSource` reads the 18 current review/blueprint/policy/
  governed/blob families in a tenant-bound repeatable-read snapshot. The
  snapshot pins exact source object versions, preserves PostgreSQL timestamp
  precision, contains no current business input and creates no formal row.
  Source bytes are read and verified only after that SQL transaction commits.
- Expand-only migration284 adds a private immutable-identity source intent
  queue with forced tenant RLS, leases, retries and a closed prepared reference.
  The approval command/time/actor/intended ID survive retries; enqueue allocates
  no number. Metadata, forecast/production shapes and both executable native
  schema contracts include the observed generated delta. Both283/284 apply
  twice successfully in the disposable SQL fixture.
- `documentArchiveReleaseProducer` claims an intent, preserves or reuses its
  immutable source, then calls the existing formal authority. Canonical release
  and intent completion commit together. A completed intent drops its prepared
  reference; the permanent minimal canonical reference remains. Producer and
  finalization archive I/O are asserted outside SQL transactions.
- Aggregate application health now includes queued/claimed/retrying source
  intents before formal commit and the canonical finalization work afterwards,
  without counting the same command twice. It retains existing safe counts,
  timestamps and error-code fields sent by Core's optional v2 SaaS provider.
  The reporting provider requires migrations283/284. No public payload extension
  or SaaS source change was necessary in this continuation.

Observed normal-path proof now seeds actual current working SQL rows, enqueues
approval, saves the source and releases00/01. Between releases the fixture
replaces the current review/BP rows and current input; reading00 still obtains
its original reason, review and input/template facts from the archive. Original
object access is removed for the final reads. Optional approved-PDF retention
also follows the same queue/producer path. Another tenant sees no intents or
canonical refs. No production historical formal table exists in this fixture;
current working blob/blueprint/governed tables do exist. These are thin typed
fixture tables, not proof of the complete successor production FK/trigger layout.

One bounded interrupted-save proof injects a database failure after source
archive commit but before recording its prepared reference. Health becomes
DEGRADED with a safe code. Retry discovers the original source, performs no
second SQL snapshot or current-object read, commits the same intended identity
and subsequently finalizes it. A deliberate producer mutation that discards
that source is killed by this normal retry journey. Together with the three
existing package mutation probes, four explicit mutation probes pass; this is
not a whole-system mutation-score claim.

Exact selected commands (same cached backend image as the previous record):

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js' ./test.sh run --suite backend_unit
tools/migration/check --changed-files-file tmp/archive-slices/S03a/migration-paths.txt --json
```

Final **PASS44/44, cleanupPASS**, authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T130718Z-1248536-shard-backend-core.backend-unit.scheduled-e50fe314/summary.json`.
Result: `isyreport-core/tmp/archive-slices/S03a/intent-retry-result.json`.
Preceding source-capture and first queue results were each43/43PASS:
`graph-20261110T124926Z-756766-shard-backend-core.backend-unit.scheduled-3b0bc612`
and `graph-20261110T130504Z-1184332-shard-backend-core.backend-unit.scheduled-e3050dbe`.
Migration authoring **PASS**, no findings:
`isyreport-core/tmp/archive-slices/S03a/intent-migration-check.json`.
Node syntax and scoped `git diff --check` passed. No full gate was needed:
these checks directly exercise the changed tenant/release safety boundary;
release/deployment qualification was not requested. Existing SaaS projection/UI
source was unchanged, so the preceding passed SaaS baseline was not repeated.

**Next, without redoing this component proof:** connect the queue to real
approval completion and add an explicit composed producer/finalizer worker;
then finish coherent runtime selection, existing HTTP/history/reproduction and
permanent publication/late-evidence/WorkOrder appenders. Keep existing runtime
v1 until that selection is coherent. The successor production FK/trigger/source
layout, current-state consistent backup, coverage-aware rotation/recovery,
S06a migration rehearsal and final composed smoke remain unfinished. Migration
qualification must also account for the new tenant relations in the pinned
mobility catalog; do not silently exclude or remap archive roots. Operational
completed-intent retention belongs with explicit worker configuration, not the
permanent archive catalog. Goal remains active; a full pipeline PASS is not claimed.


### S03b continuation — configured approval, polling and SaaS health selection

Previous goal turn: **PROGRESS**, adding the actual current-source SQL reader,
durable producer queue, SQL/tenant proof and44/44 focused result. This turn also
makes concrete runtime progress; the full goal remains active.

Implemented in Core:

- `documentArchiveRuntime.js` validates one explicit Core application flag plus
  application socket/private-token file and bounded polling interval. Absent/
  false needs no archive credential, SDK, database or object reader. No devbranch
  environment/deployment configuration was changed. Core configuration is now
  documented in adoption-contract section10, the backend README and config guide.
- The existing `releaseFormalRevision` entry point selects the source intent
  queue under that flag. Both real review callers already share this authority;
  no separate approval or number rule was introduced. The HTTP release endpoint
  returns202 with the intent receipt. Formal signing's accepted workflow result
  retains the queued receipt and replays it without a fabricated formal ID.
- The shared formal command digest is unchanged for the existing path and now
  also binds queued requests. Migration284's local/unreleased queue retains the
  original expected document code; producer/commit use it unchanged. Intent
  completion requires that same canonical digest/root/identity. The permanent
  minimal canonical reference authorizes replay independently of operational
  intent retention. No new archive body is stored in production.
- Default history/provenance calls use the same flag and configured archive
  client. There is no error fallback into legacy history SQL. Explicit archive
  injection remains available to existing component callers/tests.
- The API's selected startup runs the composed source/finalization worker;
  normal shutdown drains it. The selected worker replaces the v1 archive,
  WorkOrder-archive, independent-protection, recovery and integrity workers;
  those successor operations still need their real consumer adoption. A bounded
  due-tenant SQL selector skips not-yet-due retries, and one source failure does
  not suppress independently pending finalization. Signals expose only stage,
  state, safe code and time. SQL source capture uses a tenant-bound read-only
  repeatable-read transaction, followed by exact-version read-only object access.
- For a Core agent in this selected mode, aggregate application archive health
  is automatically required. It must use the v2 backup bridge/control socket;
  explicitly disabling the provider fails configuration. Existing standalone/
  backup-only default mode still has no Core DB/reporting dependency. The public
  payload and SaaS application source are unchanged, so the earlier SaaS baseline
  remains the source of its existing projection/UI evidence, not a new run claim.

Normal-path evidence now drives revision01 through the actual configured poller
using the production due-tenant SQL selector against disposable PostgreSQL. It
observes SOURCE/RELEASED then FINALIZATION/PRESERVED signals, stable canonical
replay and automatically selected history/provenance. Revision00 retains the
interrupted-source-save/retry mutation proof. Another test calls real formal
review signing with the actual default release service, verifies one queued
intent, null premature formal ID and exact accepted approval replay. Its
workflow, signer/storage and SQL ports are synthetic; it is not real renderer,
provider publication, browser or full production-schema qualification.

Validation hypothesis: select the release/tenant/approval/configuration boundary
and existing adjacent default-path regressions. No full gate or edge-case matrix
was needed. Initial command:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js tests/documentReviewerSignReleaseService.test.js tests/documentRevisionRoutes.test.js tests/installationAgent/main.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js tests/documentReviewerSignReleaseService.test.js tests/documentRevisionRoutes.test.js tests/installationAgent/main.test.js' ./test.sh run --suite backend_unit
```

Initial aggregate **FAIL**,145/146 passed, cleanupPASS. The sole failure is the
already documented L1 image-bearing legacy detail smoke:
`REVISION_RETAINED_VALUE_PROHIBITED`, expectedHTTP200/actual409 at
`backend/tests/documentRevisionRoutes.test.js:510`. The new HTTP queued-release
case passes in that same run. Its existing retained-value reader/image fixture
was not edited. Authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T131756Z-1539543-shard-backend-core.backend-unit.scheduled-c788e3ab/summary.json`.
Result and retained bounded diagnostic:
`isyreport-core/tmp/archive-slices/S03a/runtime-result.json` and
`isyreport-core/tmp/archive-slices/S03a/runtime-failure-log.json`.
Do not relabel that aggregate PASS, suppress L1 or rerun the unchanged failure.
L1 remains owned by the current active-work/conformance ledger; no unrelated
legacy-detail repair was performed here.

The final due-tenant query/context refinement was checked with the same focused
source/approval/reporting selection, without re-executing the unchanged route
file failure:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js tests/documentReviewerSignReleaseService.test.js tests/installationAgent/main.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js tests/documentReviewerSignReleaseService.test.js tests/installationAgent/main.test.js' ./test.sh run --suite backend_unit
tools/migration/check --changed-files-file tmp/archive-slices/S03a/migration-paths.txt --json
```

Final selected **PASS112/112, cleanupPASS**, including the existing four mutation
probes. Authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T132232Z-1668432-shard-backend-core.backend-unit.scheduled-8b1cd68d/summary.json`.
Result: `isyreport-core/tmp/archive-slices/S03a/runtime-final-result.json`.
Migration authoring **PASS**, no findings:
`isyreport-core/tmp/archive-slices/S03a/runtime-migration-check.json`.
Migration284's new expected-code field/guard matches both generated native
schema contracts in the disposable fixture. Node syntax and scoped whitespace
checks passed. No build, push, restart, migration of existing data or deployment
was performed.

**Next required implementation:** finish physical current-head/candidate adoption
before calling a full real application journey ready. The current production
candidate predecessor/committed revision, document current-formal pointer and
other operation foreign keys still reference `document_revision`; current guards
and projections still assume those historical rows. The new reference commit
also needs the real current-candidate/head publication transition once that FK
layout is adopted. The fixture's current tables intentionally lack those v1 FKs,
so its00/01 proof is not a production-schema PASS. Freeze the precise v2 target
schema and adoption mechanism, update the actual reserve/current-head path, then
connect archive detail/reproduction and publication/customer/WorkOrder evidence
appenders. Do not manufacture formal body rows to satisfy old FKs or enable
this mode in an existing installation prematurely. S03d coherent capture,
coverage-aware rotation/recovery, qualified source migration, job-aware SaaS
commands and the final composed smoke are still required by the original goal.


### S03a/S03b continuation — native identity FKs, current pointers and setup health

Task class: `high_risk_surface`; this changes the optional identity schema,
current formal commit and status reporting. Previous turn: **PROGRESS**,112/112
focused runtime checks and a retained unrelated L1 route failure. This turn also
makes implementation progress; it does not complete the entire archive system.

Implemented:

- Expand-only migration285 installs the optional immutable global identity-layout
  marker, source guard and explicit privileged empty-source adoption operation.
  Default SQL migration execution does not activate it. Adoption rejects any
  existing formal-body row, never deletes history, repoints the existing scoped
  revision FKs to the canonical minimal reference, seeds current heads and admits
  new-document heads. Repeat adoption preserves the original marker. PUBLIC
  execution is revoked and an unprivileged synthetic role is denied.
- The old `document_revision` table is empty after this fresh-source adoption;
  its INSERT guard rejects new formal bodies. Keeping that protected empty table
  is not a duplicate history catalog. Existing-data transfer is still S06a.
- `documentArchiveIdentityLayout` derives the exact FK delta for either checked
  shadow/direct counter contract. The state-aware verifier reads this explicit
  layout separately from the counter state. Base contracts retain disabled-mode
  semantics; no extra full schema copies or guessed fallback were introduced.
  API startup rejects configuration/layout disagreement and a selected archive
  without adoption; disabled mode supports an absent pre-expansion function.
- The archive formal branch now calls the existing current-projection CAS and
  marks the current candidate COMMITTED atomically with its minimal reference
  and source-intent completion. Canonical replay does not alter a later source.
  The real reservation service consequently derives01 from committed00.
- Selected Core status checks adoption before counting work. An unadopted source
  cannot report an empty READY queue: it becomes UNAVAILABLE with null counts.
  The durable v2 bridge forwards only the allowlisted safe setup code
  `DOCUMENT_ARCHIVE_IDENTITY_LAYOUT_REQUIRED`; arbitrary provider exceptions
  remain generic. Public protocol/SaaS projection fields are unchanged.

The native SQL fixture now applies native candidate checks/identity guard and
native candidate/receipt/document revision FKs, invokes the existing direct
projection function and real reservation service, then reserves/releases00/01.
It compares activated FK definitions with the derived contract, checks current
pointer/COMMITTED state and confirms the formal-body table stays empty and
rejects inserts. Mutation probes still exercise the normal source/retry journey.
Typed other working families and explicit test-only working-set replacement
remain: this is not the full production trigger stack or automatic retirement
of superseded review/BP/blob/receipt metadata. The reporting proof also reads
real disposable SQL before/after adoption and sends the setup code through the
existing durable private-v2 bridge/outbox fixture without provider text.

Selected validation hypothesis: prove the changed tenant/reference/current-head
boundary and its reporting, plus existing reserve/release/read/approval defaults.
No full gate or exhaustive edge-case coverage was needed. Final Core commands:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js tests/documentFormalRevisionService.test.js tests/documentReviewerSignReleaseService.test.js tests/installationAgent/main.test.js tests/installationAgent/payloadFixtures.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js tests/documentFormalRevisionService.test.js tests/documentReviewerSignReleaseService.test.js tests/installationAgent/main.test.js tests/installationAgent/payloadFixtures.test.js' ./test.sh run --suite backend_unit
```

Final **PASS158/158, cleanupPASS**, authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T135036Z-2441064-shard-backend-core.backend-unit.scheduled-021d991f/summary.json`.
Result: `isyreport-core/tmp/archive-slices/S03a/identity-final-result.json`.
The preceding corrected source-only reproducer also passed18/18:
`graph-20261110T134154Z-2201185-shard-backend-core.backend-unit.scheduled-e50edb5b`.

Schema contract selection uses its own managed selector (no backend exact-target
variable, because that adapter owns its file pattern):

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ./test.sh plan --suite schema_contract
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ./test.sh run --suite schema_contract
tools/migration/check --changed-files-file tmp/archive-slices/S03a/migration-paths.txt --json
```

Schema suite **PASS**, authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T133922Z-2129762-shard-backend-database.schema-contract.unit-2b943e86/summary.json`.
Its15/15 migration-static prerequisite was planner-approved REUSE from
`graph-20261110T133756Z-2087788-shard-backend-database.migration-authoring.stati-fa610e4e`.
Final migration authoring **PASS**, no findings:
`isyreport-core/tmp/archive-slices/S03a/identity-migration-check-final.json`.
Both native base contracts contain the generated expansion delta; the activated
FK comparison uses the deterministic derived variant. Syntax and scoped diff
whitespace checks passed. No production build, commit, push, deployment or
explicit existing-data migration/activation was run. SaaS application source was
unchanged; its earlier baseline was not repeated for unchanged projection fields.

Retained early diagnostics are not successful qualifications: the first combined
suite invocation passed the backend target selector into the schema adapter and
was rejected before product execution (`identity-result.json`, core CANCELLED,
schema FAIL). Separate selectors repaired that invocation. The first core SQL
run then found a malformed quote in the new synthetic CREATE TABLE expression
(42601 at the fixture line445;116/120 passed). Its source was corrected and the
precise18-case reproducer passed before final158/158. These are fixture/selector
corrections, not production defects or force-rerun excuses. The earlier L1 image-
detail failure remains recorded and was not suppressed, repaired or rerun here.

**Next implementation:** replace test-only working-set clearing with a verified
archive handoff/retirement path for superseded current review, blueprint, blob
and operational command metadata. Preserve durable command replay and all late
publication/customer/WorkOrder facts. Keep the permanent archive immutable and
require verified handoff before retiring SQL working rows; do not silently drop
uncovered metadata. Then connect full archive detail/reproduction
and publication appenders. Qualified physical production selection/capture,
coverage-aware rotation/recovery, existing-history migration, job-aware SaaS
commands and final composed smoke still remain. A protected empty formal-body
table alone is not a complete source split or full working-pipeline proof.
Goal remains active.


### S03a/S03b continuation — verified working handoff and archived reservation replay

Task class: `high_risk_surface`: this implements guarded retirement of working
SQL rows after archive preservation. Previous turn made **PROGRESS** on native
identity/current-head references and158/158 checks. This turn implements the
actual handoff; it does not mark the whole system complete.

Implemented:

- Current SOURCE capture now includes candidate-bound command receipts and all
  occurrence metadata, using the existing typed kernel format. Available exact
  occurrences still supply the bytes. The source relation set is now19.
- Migration286 installs the explicit retirement operation, private transaction
  scope and permanent minimal command locators. It performs no handoff during
  migration. The scope is tenant/RLS protected, not publicly writable/readable,
  cannot be updated and contains only a closed primary-key string plan. It is
  inserted/removed in the same transaction; no committed scope row remains.
- Finalization verifies SOURCE/binding outside SQL, compares all twelve current
  working families under the document/row locks, then retires those verified
  rows and records PRESERVED in one transaction. Candidate closure fields are
  checked against the canonical revision; occurrence verification/expiry fields
  remain operational. Changed or uncovered working facts block handoff.
- Seven existing immutable guards retain their default behavior and admit only
  the exact planned working DELETE during that private transaction. Direct
  deletion still fails. Permanent archive objects/references have no purge path.
  Native FK inspection keeps blob metadata required by another current operation.
  No physical MinIO objects, current business input or shared configuration are
  deleted by this operation.
- Before working command bodies leave SQL, `document_archive_command_reference`
  retains only tenant/document/command IDs, digest and canonical release-command
  ID. Reservation replay resolves the original receipt from the verified archive
  and compares the digest. Current working receipts and archived locators are
  disjoint lifecycle states; archive failures never become a fresh reservation.
  Other receipt consumers that query by document/action still need their archive
  adapters, rather than reintroducing historical receipt bodies into SQL.

The updated normal SQL journey no longer truncates or explicitly clears its
working set. It reserves/releases00, hands off its metadata through the real
finalizer and reserves01 normally, then reads old history/provenance and original
reservation results from the archive. Native working FKs and all seven DELETE/
UPDATE guards run in the disposable fixture. An injected failure after actual
retirement but before PRESERVED rolls back the working deletes and command
locators: the COMMITTED candidate/receipt remains and status becomes DEGRADED/
RETRY_WAIT with a safe code. Retry completes using the same immutable binding.
An independent current operation's native FK keeps a shared signature blob and
occurrence; other unused working metadata disappears. Private scope/operation
privileges and other-tenant locator reads are denied. Current document input and
formal pointers remain correct. Existing package/source mutation probes pass.

Smallest first check: the existing archive service file **PASS18/18**, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T141055Z-2994497-shard-backend-core.backend-unit.scheduled-61414dad/summary.json`.
Result: `isyreport-core/tmp/archive-slices/S03a/retirement-result.json`.

The selected adjacent default reserve/release/read/approval and reporting cases
were justified by the changed receipt lookup/finalization boundary:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js tests/documentFormalRevisionService.test.js tests/documentReviewerSignReleaseService.test.js tests/installationAgent/main.test.js tests/installationAgent/payloadFixtures.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentFormalReleaseService.test.js tests/documentFormalReleaseMigration.test.js tests/documentFormalRevisionService.test.js tests/documentReviewerSignReleaseService.test.js tests/installationAgent/main.test.js tests/installationAgent/payloadFixtures.test.js' ./test.sh run --suite backend_unit
```

**PASS158/158, cleanupPASS**, authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T141414Z-3087436-shard-backend-core.backend-unit.scheduled-87e281f7/summary.json`.
Result: `isyreport-core/tmp/archive-slices/S03a/retirement-final-result.json`.
After tightening the SQL handoff plan to permit only closed primary-key strings
and require candidate retirement, only its actual archive fixture needed another
run; unchanged adjacent tests were not repeated:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js' ./test.sh run --suite backend_unit
tools/migration/check --changed-files-file tmp/archive-slices/S03a/migration-paths.txt --json
```

Final focused **PASS18/18, cleanupPASS**, authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T142707Z-3439736-shard-backend-core.backend-unit.scheduled-065d6423/summary.json`.
Result: `isyreport-core/tmp/archive-slices/S03a/retirement-result-closed.json`.
Migration authoring **PASS**, no findings:
`isyreport-core/tmp/archive-slices/S03a/retirement-migration-check-final.json`.
The fixture compares the generated native delta, including both new tables and
all changed guards/functions, with both checked schema states. Syntax and scoped
whitespace checks passed. No full gate was needed; these checks exercise the
changed safety boundary directly. No production build, commit, push, deployment
or explicit existing-data migration was run. SaaS application/protocol source was
unchanged; existing safe retry fields report handoff failures, so its earlier
baseline was not repeated for unchanged source.

**Next required implementation:** archive-aware full detail/retained-value/raw
reads and historic reproduction; current review admission/publication and late
customer/WorkOrder facts must consume/append archive facts after working SQL is
gone. Do not put historical SQL bodies back to satisfy these unconverted readers.
The current fixture uses typed columns/native FKs/working guards, not the entire
production insertion/renderer/provider stack. Real current artifact/source-file
ownership and completed capture/job retention must join the physical split before
S03d's Production Data backup can be qualified; this handoff intentionally never
removes source MinIO bytes. Existing-data transfer, coherent capture, coverage-
aware rotation/recovery, job-aware SaaS commands and final composed smoke still
remain. The original goal stays active.


### S03b continuation — retained values after handoff and image-detail repair

Task class: `high_risk_surface` because the selected archive reader crosses the
tenant/document/revision boundary. This changes Core consumer source only; no
migration/config activation, generic service protocol or SaaS application code.

The normal detail route's retained-value reader previously still joined the old
SQL revision/blueprint/occurrence rows. After verified working handoff that path
had no historic input source. It now uses `readArchiveDocumentRevisionSource`,
which selects the minimal tenant/document/revision-scoped reference and reuses
the verified SOURCE/BINDING resolver. The resolver also checks the canonical row's
revision ID. Selected blueprint descriptor/usage bytes come from the private
archive client; their exact size/hash and full usage coverage are checked before
business values are projected. Archive failure propagates; there is no mutable
current-input, old SQL or original-MinIO fallback. Archive-off uses the existing
explicit SQL/object path.

This also repairs the existing L1 image-bearing detail failure. Complete original
usage bytes are verified first, then only the exact string bucket/object_key pair
in a canonical-data array record is excluded as image transport addressing. All
captions, attachment IDs and other business leaves remain. Arbitrary locator
fields and a credential inside the same image record still fail explicitly.
No old sealed bytes or hashes are rewritten. This read projection does not
qualify clean new capture; that and the composed browser/target remain pending.
The owning Core lookup contract, implementation map, active work and conformance
ledger now distinguish this local repair from the older RED/live observations.

The archive fixture now uses valid descriptor/closed usage content instead of
placeholder bytes. Its actual native-FK/guard working handoff releases00/01,
removes old working SQL and original source access, then the actual selected
retained-value reader returns00's original title and image caption. MinIO reads
are explicitly prohibited in that assertion. The existing real Express HTTP
image-detail smoke now responds200 rather than409 and returns no locator fields.
Secret denial still passes. Two bounded source mutations (stop image transport
projection; bypass byte hashing) are detected by the same value/integrity oracles;
the existing four package/source retry mutation probes remain included.

Validation hypothesis: archive handoff must not make normal historic detail
unreadable, and fixing image projection must not return storage addresses or
weaken integrity/credential denial. The three existing owning test files cover
the actual changed source read boundary, default route behavior and the observed
regression. No wider suite, full gate, build or repeat browser prerequisite
journey was justified for this slice.

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentRevisionEvidenceRevealService.test.js tests/documentRevisionRoutes.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentRevisionEvidenceRevealService.test.js tests/documentRevisionRoutes.test.js' ./test.sh run --suite backend_unit
```

Before implementation, **RED54pass/5fail**, exit1, cleanupPASS. Three archive
consumer cases lacked SQL history; the existing image service/HTTP regressions
failed with REVISION_RETAINED_VALUE_PROHIBITED. Retained authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T144339Z-3890862-shard-backend-core.backend-unit.scheduled-00240792/summary.json`.
Saved diagnostics: `isyreport-core/tmp/archive-slices/S03a/detail-red-result.json`
and `detail-red-tail.log`; retained failure classified before changing source.

After implementation, **PASS64/64**, exit0, cleanupPASS, no skipped cases:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T144541Z-3949310-shard-backend-core.backend-unit.scheduled-7dd5d4d2/summary.json`.
Plan/result: `isyreport-core/tmp/archive-slices/S03a/detail-plan.json` and
`detail-result.json`. Syntax, scoped whitespace and navigation results are
recorded in the current handoff. No commit, push, build, deployment or existing-
data mutation; the original goal remains active.

**Next required implementation:** archive-backed historic reproduction and raw
entry/signed-artifact delivery, then remaining history/comparison/review admission,
publication and late customer/WorkOrder facts. Keep original SOURCE/BINDING
immutable and preserve formal numbering. Real source-file/job retention,
coherent Production Data capture, coverage-aware rotation/recovery, existing-data
migration, job-aware SaaS commands and final composed smoke remain required.
SaaS reporting implementation/evidence from prior slices is unchanged; do not
rerun its baseline for an unchanged UI/API merely to inflate confidence.


### S03b continuation — historical execution source after SQL handoff

Task class: `high_risk_surface` for selected tenant/archive source resolution and
current renderer-execution admission. No migration, protocol or SaaS source
change. The preceding goal turn made progress: archive-backed retained values
and the local L1 service/HTTP repair were implemented and passed their focused
normal-path/mutation selection. This continuation advances reproduction itself.

The existing `resolveRegisteredDocumentBlueprintManifest` now selects a verified
archive source for formal history when the archive runtime is explicitly enabled.
The actual worker already calls that resolver through the existing reproduction
entry point. The requested blueprint must match the canonical formal binding.
`readArchiveDocumentBlob` requires an object in that source's verified manifest
with exact size/hash. The full selected blueprint manifest/entry roles/media/
profile identity and every selected entry's bytes are verified before execution;
content is loaded once per hash. Complete frozen descriptor/input-usage coverage
is checked. The existing versioned materializer constructs the same QueueLab
execution manifest, without original MinIO/SQL blueprint/occurrence reads or
mutable input/template fallback. Review generation/archive-off keep their path.

The new `resolveArchivedDocumentRenderProfileExecution` selects the exact
original tenant/profile/hash from the shared current registry and uses the same
common execution selector as v1. Current SAFE/quarantine/qualification policy is
not duplicated in the archive adapter. Frozen SAFE metadata cannot override a
later quarantine; qualified substitution still follows the existing format and
approved-hash requirements. This is current execution permission, not a live
input/template dependency. Original source identity/closure stays immutable.

The archive fixture now uses the real descriptor builder, closed input-usage
map and original code/revision variables plus a declared synthetic template.
Its actual working handoff releases00/01, removes old working SQL/original source
access, then rebuilds00's execution manifest for PDF and DOCX requests. It checks
original title, image caption, revision00 and exact template-version1 bytes
while01 is current, with original object reads forbidden. A later current
profile quarantine without qualification is denied. Two new bounded mutants
(return to SQL; treat every profile as SAFE) are detected by the same scenario;
existing archive/source-retry/retained-value mutation probes remain included.

Validation hypothesis: moving historical working data must not remove the exact
source needed by the existing materializer, and archive preservation must not
bypass current unsafe-renderer admission. The owning normal SQL/source-loss
fixture plus default reproduction/profile/materializer/retained-value tests
cover those changed dependencies; the archive contract selection also covers
the upgraded shared fixture. No exhaustive edge-case suite/full gate was needed.

Initial selected archive service, reproduction/profile and execution tests,
before implementation: **RED33pass/2fail**, exit1, cleanupPASS, both actual
source-loss scenarios failed RENDER_PROFILE_COMPATIBILITY_BLUEPRINT_NOT_FOUND:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T145501Z-12389-shard-backend-core.backend-unit.scheduled-41dbbc70/summary.json`.
Result/diagnostic: `isyreport-core/tmp/archive-slices/S03a/reproduction-red-result.json`
and `reproduction-red-tail.log`. The retained failure was inspected before edits.

Final selected command (plan reported EXECUTE):

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReproductionService.test.js tests/documentBlueprintExecutionContract.test.js tests/documentRevisionEvidenceRevealService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReproductionService.test.js tests/documentBlueprintExecutionContract.test.js tests/documentRevisionEvidenceRevealService.test.js' ./test.sh run --suite backend_unit
```

**PASS57/57**, exit0, cleanupPASS, no skipped cases:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T145731Z-84210-shard-backend-core.backend-unit.scheduled-28a56b49/summary.json`.
Plan/result: `isyreport-core/tmp/archive-slices/S03a/reproduction-plan.json` and
`reproduction-result.json`. Node syntax checks passed for the three changed
services, fixture and owning service test. Core adoption §14, blueprint generation
boundary, implementation map and conformance record now state this exact result.
No build, commit, push, deployment, existing-data activation or SaaS change.

**Limits and next action:** this is execution-source materialization with
synthetic template bytes; no renderer ran and no generated DOCX/PDF was delivered.
The real enqueue still joins document_revision/document_blueprint. Worker success
still reads the old formal row, then inserts document_generation_receipt and
updates document_revision_reproduction. Both operational tables have a native
(tenant,document,blueprint_id) FK to the retired blueprint body; reproduction also
has formal-revision and generation-receipt FKs. Its transient delivery service
already uses the reproduction/receipt/queue identities rather than joining the
blueprint, so keep that owner when adapting admission/result records. Explicitly
bind archive-mode operational requests/results to the canonical source reference;
do not recreate historical blueprint bodies/stubs or remove scope constraints
as a workaround. Permanent reproduction receipts still need their archive append
owner. This queue/result integration is the next S03b dependency before actual
renderer/output smoke. All earlier required physical source/job split, coherent
production capture, recovery/rotation, publication/late facts, tenant delivery,
SaaS job commands, migration rehearsal and final composed smoke remain open.


### S03b continuation — operational reproduction queue, result and delivery

Task class: `high_risk_surface`: existing table-mode constraints, canonical tenant/
document/revision/root references and worker completion changed. The preceding
turn made concrete progress by implementing archive-only execution-source reads;
this continuation connects their operational caller/result owner.

Migration287 was allocated with `tools/migration/new`; it is expand-only, repeat-
safe and was applied only in owned disposable fixtures. No existing-data transfer,
activation or deployment was run. Existing SQL-mode reproduction/receipt records
still require their blueprint and retain the original FK. Archive-mode operational
records carry canonical source roots and null SQL-body blueprint references, with
closed mode checks, matching native source/receipt FKs and adopted-layout/root-
immutability guards. They do not recreate old blueprint bodies or strip scope
constraints. Tenant RLS and existing identity/receipt guards remain in force.
Both checked native schema states were updated only for the produced table delta
and new trigger function, using the actual PostgreSQL16 schema builder. Migration
metadata, production-shape contract and forecast query pack share the owning test
files; the fixture verifies sources_ready -> reproduction_references_installed.

The existing enqueue service resolves the verified archived formal source and
current authorized document/code, then emits the same kind of durable queue job
with explicit version2/source root. Replay retains the original request/job.
Archive-off remains version1. The worker requires its selected job version,
reconstructs from archive and, after its existing queue/lease success fence,
calls the shared completion service inside the same tenant transaction. The
completion service rechecks formal blueprint/root identity, preserves output/
profile/equivalence rules and inserts a matching operational receipt/request.
The existing transient delivery service creates its normal audited bounded link.

The focused native scenario now enqueues/replays PDF/DOCX00 after01 and real
working handoff, reconstructs the old source with original object reads forbidden,
completes with synthetic output evidence and creates an audited delivery link.
It checks source-root immutability and matches both checked migration schema
deltas. Existing source-selection/current-profile and package/source-retry
mutation probes still run through the normal scenario. A direct SQL-mode shared-
completion test covers the default receipt and approved-PDF equivalence path.

Initial selected owning command/environment:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentRevisionReproductionService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentRevisionReproductionService.test.js' ./test.sh run --suite backend_unit
```

**PASS32/32**, exit0, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T151129Z-471486-shard-backend-core.backend-unit.scheduled-b46e18b8/summary.json`.
Result: `isyreport-core/tmp/archive-slices/S03a/queue-result-3.json`.
Earlier retained failures were fixture setup, inspected and fixed before rerun:
`graph-20261110T150707Z-348523-shard-backend-core.backend-unit.scheduled-1465a8d1`
(predecessor fixture tried post287 native unique/FK definitions before adding
new columns) and
`graph-20261110T150903Z-402683-shard-backend-core.backend-unit.scheduled-1e2508a0`
(query-pack path used host-relative layout instead of the managed ISY_REPO_ROOT).
Both were26pass/6fail, cleanupPASS; neither is product qualification.

Migration authoring:

```bash
tools/migration/check --changed-files-file tmp/archive-slices/S03a/queue-migration-paths.txt --json
```

No findings; `isyreport-core/tmp/archive-slices/S03a/queue-migration-check.json`.
Native generation helper: `isyreport-core/tmp/archive-slices/S03a/generate-schema.sh`,
networkless PostgreSQL16/tmpfs, no production build or existing DB mutation.
Node syntax and scoped whitespace checks passed. Core adoption §15, DB and worker
READMEs, configuration routing, implementation map and conformance now describe
the selected behavior and actual qualification limit.

The directly affected archive/default worker/delivery selection was expanded to
include migration assertions, transient delivery and worker execution boundary.
`graph-20261110T151334Z-530493-shard-backend-core.backend-unit.scheduled-003027e1`
completed67/67 native assertions with cleanupPASS but is aggregate **FAIL**:
SUITE_INPUTS_CHANGED_DURING_EXECUTION, because the agent edited hashed worker
README documentation while it ran. This rejected run is not completion evidence.
Finish all Core input edits, then replan/reexecute the same selected command
without edits during execution; preserve its truthful result below.

**Validation hypothesis:** the actual selected request/source/result/receipt tuple
must survive removal of historic working bodies, and the shared completion move
must not break default worker/delivery behavior. The owning native fixture and
these directly affected tests answer that question. No full gate, unrelated
suite or exhaustive edge-case expansion is justified. No commit, push, build,
deployment, existing-data activation or SaaS source change occurred.

**Qualification limit/next work:** synthetic template/output bytes and a signing
port do not prove renderer output, real MinIO download or the entire claimed-job
process/lease lifecycle. Run the actual renderer/output normal smoke next using
existing disposable infrastructure. Permanent reproduction receipts still need
verified archive append and bounded SQL operational retirement; raw archived
entry/signed-evidence delivery remains incomplete. All earlier source/file/job
split, coherent capture, recovery/rotation, publication/late facts, SaaS job-aware
controls, existing-history migration and final composed smoke remain required.
The original goal stays active.


Final frozen-input result for the operational reproduction continuation:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReproductionService.test.js tests/documentRevisionReproductionMigration.test.js tests/documentReviewGenerationMigration.test.js tests/documentRevisionTransientArtifactService.test.js tests/sidecarPDFworker/executionBoundary.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReproductionService.test.js tests/documentRevisionReproductionMigration.test.js tests/documentReviewGenerationMigration.test.js tests/documentRevisionTransientArtifactService.test.js tests/sidecarPDFworker/executionBoundary.test.js' ./test.sh run --suite backend_unit
```

Plan reported EXECUTE. **PASS67/67**, managed exit0, cleanupPASS, no skipped cases:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T151647Z-621552-shard-backend-core.backend-unit.scheduled-192f6e4b/summary.json`.
Plan/result: `isyreport-core/tmp/archive-slices/S03a/queue-final-plan-frozen.json`
and `queue-final-result-frozen.json`. No Core declared source/documentation input
was edited during this execution; the earlier input-drift rejection remains a
separate FAIL and was not bypassed or relabelled. Syntax, scoped whitespace and
`node tools/agent/check-navigation.mjs` all passed before the frozen run.
The native source/root/receipt path and default worker/delivery regressions are
locally proved to this extent; actual renderer/MinIO, permanent receipt append/
operational retirement and the full final smoke are not proved by67 component/
native checks. Continue the next real-output slice; preserve the full active goal.


### S03b continuation — real output adapter and preserved private diagnostics

The preceding turn progressed the canonical-root queue/result path (67 focused
checks). This continuation adds the actual renderer/MinIO integration case, not
a new runner. Its native handoff/source/request/result scenario was extracted
from documentArchiveService.test.js into shared `documentArchiveScenario.js` and
`documentArchiveApplication.js` helpers. A real-template/render/store callback
keeps the existing standard path and mutation oracles; the fixture factory can
supply valid DOCX and promoted composition/environment. Default fixtures keep
their original source-only behavior. The new integration file is registered in
backend_integration and its backend-core executed closure; inventory and catalog
compilation pass. The suite now identifies backend, DOCX engine and Gotenberg
images; the test converter selection retains the existing Gotenberg8 default.
Both explicit worker/renderer profiles are required, otherwise the higher-layer
case is truthfully skipped and cannot qualify real output.

The new case calls the actual read-only, credential-free historic-render service
and its real DOCX/Gotenberg engines, then writes/gets temporary MinIO outputs.
It requires old title, printed00 and template1 in PDF text/DOCX XML and exact
retrieved bytes/hash. The SQL path still actually retires working history before
these reads. Archive application API/review evidence remains controlled fixture
material; full generic-service/worker-lease/provider composition is not claimed.

The extracted fixture initially failed with a missing local
currentArchiveReleaseSnapshot helper; the helper moved with its owning scenario.
Then owning archive contract/service/mutation selection **PASS28/28**, exit0,
cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T153104Z-1015390-shard-backend-core.backend-unit.scheduled-e0e512e7/summary.json`.
Result: `isyreport-core/tmp/archive-slices/S03a/render-fixture-result-3.json`.
The earlier retained FAIL is
`graph-20261110T152829Z-942765-shard-backend-core.backend-unit.scheduled-d918966e`
(22pass/6fail, cleanupPASS). A prior admission block
GRAPH_EXECUTED_CLOSURE_DRIFT was corrected by updating the existing backend-core
shard/detector together with the registry; no execution was bypassed.

Real integration reached the renderer:
`graph-20261110T153351Z-1092352-shard-backend-core.backend-integration.scheduled-33b21c1e`
**FAIL0/1**, cleanupPASS: the minimal input lacked the renderer-required CUS
partition. The fixture now includes normal empty TEN/CUS/REP/USR partitions.
Next run
`graph-20261110T153609Z-1160547-shard-backend-core.backend-integration.scheduled-2a61b0f2`
**FAIL0/1**, cleanupPASS: DOCX engine rejected the operation, but the actual
historic-render response dropped its typed private engine reason. Both runs are
retained native failures, not promoted or ignored.

That observed diagnostic loss is directly inside the user's telemetry/error
requirement. HistoricRenderChild/Service now send existing bounded
sanitizeChildFailureMeta fields, and HistoricRenderSupervisor applies the same
allowlist on receipt. No new diagnostic policy, arbitrary metadata, public queue
field or relaxed retry/admission was introduced. A private remote-failure test
checks engine/request IDs, numeric status, 2000-character detail and secret-field
exclusion; existing worker public-error projection remains included.

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/sidecarPDFworker/supervisor.test.js tests/sidecarPDFworker/executionBoundary.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/sidecarPDFworker/supervisor.test.js tests/sidecarPDFworker/executionBoundary.test.js' ./test.sh run --suite backend_unit
```

**PASS30/30**, exit0, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T153856Z-1240920-shard-backend-core.backend-unit.scheduled-165bbdf6/summary.json`.
Result: `isyreport-core/tmp/archive-slices/S03a/render-diagnostics-result.json`.
Task class is now high_risk_surface for the private diagnostic/public projection
boundary. Focused tests answer that actual boundary; no full gate was needed.
Worker README documents the shared allowlist. Syntax and scoped whitespace checks
pass. No production build, commit, push, deployment or existing service mutation.

The next exact real-output invocation (plan reports EXECUTE) is:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_DOCX_ENGINE_IMAGE=isyreport-docx-engine-test:local-input-41c960a9fe8beb4ed5cfce24bc2529ed09547266a0d05ed2f0a2256e3a01cf1d ISY_TEST_GOTENBERG_IMAGE=gotenberg/gotenberg:8 ISY_TEST_PROFILES=worker,renderer ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentArchiveReproduction.integration.test.js ./test.sh plan --suite backend_integration
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_DOCX_ENGINE_IMAGE=isyreport-docx-engine-test:local-input-41c960a9fe8beb4ed5cfce24bc2529ed09547266a0d05ed2f0a2256e3a01cf1d ISY_TEST_GOTENBERG_IMAGE=gotenberg/gotenberg:8 ISY_TEST_PROFILES=worker,renderer ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentArchiveReproduction.integration.test.js ./test.sh run --suite backend_integration
```

Current files: `isyreport-core/tmp/archive-slices/S03a/render-plan-3.json` and
`render-result-3.json`. The result was running when this memory entry was written;
do not infer PASS. Inspect the live tool handle/result before starting another
run. Its synthetic-only diagnostic prints now retain the bounded engine cause,
without manifest bytes. Next fix the actual typed renderer cause, qualify real
output and continue permanent receipt append/retirement and the remaining full
goal. Freeze Core source/docs during managed runs to avoid input-drift rejection.


The diagnostic-bearing real-output run
`graph-20261110T154058Z-1298467-shard-backend-core.backend-integration.scheduled-ad6002e9`
remained **FAIL0/1**, cleanupPASS, and now preserved the useful typed cause:
DOCX_ENGINE_STYLE_REFERENCE_MISSING, status422. The authored minimal DOCX fixture
lacked Word style definitions. Its styles relationship/content type and Normal/
Header/Footer definitions were added, matching the existing authored-template
fixture contract. Engine validation was not relaxed and no production template
was modified. This also proves that the real isolated service sends/receives
the newly preserved bounded private engine metadata.

After that fixture correction, the same explicit image/profile/target plan
reported EXECUTE, and the same real-output command above produced **PASS1/1**,
managed exit0, cleanupPASS, no skipped case:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T154255Z-1356317-shard-backend-core.backend-integration.scheduled-0e8f9038/summary.json`.
Final plan/result: `isyreport-core/tmp/archive-slices/S03a/render-plan-4.json` and
`render-result-4.json`; three selected content IDs are retained in
`render-image-identities.txt`, with resolved images also owned by the managed
integration evidence. Inventory PASS:126 managed identities/1732 test files/
102 existing runners. Navigation and scoped syntax/whitespace checks pass.

**What this now proves:** after actual native working SQL handoff and original
source access loss, formal00 (with01 current) materializes from the verified
archived input/template, renders through the actual read-only, credential-free
historic-render service and its DOCX/Gotenberg engines, records its root-bound
operational result and creates an audited link. Both PDF and DOCX are downloaded
from real temporary MinIO objects with exact byte/hash equality. PDF text and
DOCX XML contain the original title, printed00 and template1, with newer/current
content absent. PDF equivalence is REPRODUCTION, not an invented exact-approved
byte claim. The private archive API and original review/signature evidence are
still controlled fixtures; this does not qualify the real generic archive daemon,
actual human signing pixels, full claimed-job process/lease lifecycle or provider
round-trip. Those limits do not erase the newly observed real output result.

The user requested normal-path mutation coverage. A final owning archive
contract/service/mutation selection is being run once after the shared fixture's
required input partitions changed; its command remains the documented two-file
backend_unit selection and its result is recorded next. Do not rerun the real
renderer for unrelated metadata/doc-only edits. Continue permanent receipt
archive append/operational retirement and real generic-service composition next;
all remaining source split/capture/recovery/SaaS controls/migration/final smoke
requirements remain in the original goal, which stays active.


Final shared-fixture/mutation regression after the real renderer corrections:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js' ./test.sh run --suite backend_unit
```

Plan EXECUTE; **PASS28/28**, exit0, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T154538Z-1434649-shard-backend-core.backend-unit.scheduled-08a43df7/summary.json`.
Plan/result: `isyreport-core/tmp/archive-slices/S03a/render-mutation-final-plan.json`
and `render-mutation-final-result.json`. This includes the existing six bounded
package/source-retry/source-selection/current-admission mutation probes on the
final shared fixture; no extra edge-case matrix was added. The private diagnostic
selection remainsPASS30/30 and real PDF/DOCX/MinIO integration remainsPASS1/1 with
its separately stated limits. The accepted integration fingerprint records all
three selected images as resolved content identities and reusable identity
checks as valid. No Core source/docs changed during these accepted runs.

Next action: implement verified permanent reproduction-receipt archive append
and bounded operational metadata retirement, while starting the real generic
archive-daemon composition proof before declaring a complete pipeline. Continue
remaining source/file/job split, publication/late facts, coherent production
capture, recoverability/rotation, tenant access, SaaS controls and migration/final
smoke. No known blocker prevents further implementation; goal remains active.

### S03b continuation — real Core adapter, daemon and cold encrypted recovery

Implemented the next composition boundary in
`tests/integration/archiveCoreConsumer.test.mjs` and
`tests/helpers/coreArchiveConsumer.cjs`, owned by this repository's existing
local integration test contract. It starts the actual `serve` daemon, calls its
private application socket using the actual Core client/package services, and
uses real Restic operations selected through private v2 control commands.
There is no protocol fake in this detector. The Core consumer runs in an
existing cached backend image with no network, read-only source/root filesystem,
no capabilities and only its application socket/token/reference directory.
It cannot open the daemon archive volume, control socket or backup passwords.

Normal-path findings:

- Core saved and read synthetic historical revisions 00/01; replaying each
  release append returned the same immutable reference. Four complete packages
  were present (source plus release binding for each revision).
- Two independently initialized encrypted repositories completed backups with
  PASS receipts and READ_DATA verification. Production Data contained exactly
  the current marker file and minimal references, without historical bodies.
- With the daemon stopped, both snapshots were restored. Original source/archive
  trees were moved aside inside the disposable fixture and not reused. A fresh
  daemon and fresh Core process read revision 00's original reason and input
  bytes, and listed 00/01 using restored references and restored archive content.
- The real v2 observation reported independent PASS results, four packages,
  one tenant, integrity VERIFIED and no archive error. Tenant/document content,
  root paths and the application token were absent from that public projection.

Validation hypothesis: transport/schema mismatches or independent-job recovery
errors could invalidate the separately tested Core package and backup paths.
One real adapter/daemon/backup/restore journey directly detects that normal-path
failure. Existing bounded source mutation coverage remains PASS28/28; no extra
edge-case matrix or full suite was required. Task class: high_risk_surface
(tenant archive/recovery boundary), with focused qualification only.

Exact commands (working directory `isy-backup-service`):

```bash
npm run build
ARCHIVE_TEST_RESTIC=/home/admin/isyreport/isy-backup-service/tmp/archive-slices/tools/restic ISY_CORE_CONSUMER_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_CORE_SOURCE_ROOT=/home/admin/isyreport/isyreport-core node --test tests/integration/archiveCoreConsumer.test.mjs > tmp/archive-slices/core-consumer-final.log 2>&1
node --check tests/integration/archiveCoreConsumer.test.mjs
node --check tests/helpers/coreArchiveConsumer.cjs
git diff --check -- README.md TESTING_CONTRACT.md docs/ARCHIVE_AND_SEPARATE_BACKUPS_IMPLEMENTATION_PLAN.md tests/integration/archiveCoreConsumer.test.mjs tests/helpers/coreArchiveConsumer.cjs
```

Observed: TypeScript compile exit0; first real composition run PASS1/1 in
`tmp/archive-slices/core-consumer.log`; final strengthened run **PASS1/1**, no
skip, 16.6 seconds, in `tmp/archive-slices/core-consumer-final.log`. Syntax/scoped
whitespace checks exit0. Core source hash remained
`512ed72b2e702c5da5398129e5c3435cf3ff34014b0637adb4055810e79ab532`;
resolved backend image
`sha256:f8d8e0e3c2b02f10e578e7d37b64be818ac09e10c751bc89875cd722b5a5ac42`.
The final run adds exact Production Data file membership, independent job PASS
and archive integrity/error assertions. README and TESTING_CONTRACT now explain
the optional command and truthful SKIP/qualification boundary.

Scope: the consumer uses the typed legacy-import 00/01 fixture, not a running
Core database or human approval flow. This detector proves actual package/API
compatibility and encrypted cold recovery. Native current-source retirement and
actual PDF/DOCX generation remain separately proven by the preceding Core
managed results. It does not yet compose all three with SaaS, a full worker
claim/lease lifecycle, real Core database capture or external provider round-trip.
No existing services, customer data, deployment, image build, Git refs or live
configuration changed; disposable test processes and files were cleaned up.

Next: permanent reproduction-receipt package append/read and its durable worker
handoff, then bounded operational SQL retirement. Existing completed receipts
still reside in SQL and archive provenance does not yet include these late
facts. Do not delete those rows or claim final production/history separation
until verified append and minimal replay references are implemented. Remaining
source/file/job split, publication/late facts, coherent capture, rotation/recovery,
tenant access, SaaS controls, migration and final composed smoke stay open in
the original active goal. No new blocker was found.

### S03b continuation — permanent regeneration receipt handoff and archive reads

Implemented the permanent audit-receipt path across Core's existing queue
completion, optional archive worker, provenance reader and health provider.
Migration288 was allocated with `tools/migration/new
document_archive_reproduction_receipts`; no existing numbered migration changed.
It installs a forced-RLS tenant outbox/minimal immutable reference with bounded
pending payload, source FK, original request/receipt identity, leased work,
retry state and payload clearing after verified preservation. It expands only;
it activates no runtime or customer layout and changes no RxDB served shape.

Core changes:

- `documentArchiveReproductionReceipt[.v1.schema.json]` defines strict audit
  facts and immutable REPRODUCTION_RECEIPT packages. It preserves actual
  requester/request digest, exact original request/start/completion times,
  output hash/size/type, equivalence and renderer-profile evidence. It verifies
  canonical release/source/blueprint/profile identity. Generated output bytes,
  download URLs, MinIO object keys and arbitrary diagnostics are excluded.
- `completeDocumentRevisionReproduction` stages those exact facts in the existing
  completion transaction after its normal checks/fence. A failed stage rolls
  back the same completion; no new success identity/time is synthesized on retry.
  Archive-off stages nothing and retains its SQL path.
- `documentArchiveReproductionWorker` claims work, commits the claim, saves the
  package outside SQL, then clears the payload and binds its verified root in a
  short fenced transaction. Replaying an append uses the original receipt ID.
  The configured pipeline and tenant discovery now include this work.
- Archive provenance discovers/verifies late regeneration facts directly from
  the archive catalog, shows their generation receipt/timeline, and requires no
  original operational SQL row to read that permanent fact. Required-root
  enumeration includes the receipt package roots.
- The existing aggregate application health includes these archive work items.
  A failed receipt save yields DEGRADED/RETRY_WAIT with a safe code; successful
  retry clears the active error. The existing SaaS payload shape needs no new
  sensitive field or parallel telemetry system. Protocol README now clarifies
  that counts include late receipts, not just distinct formal revisions.

Schema contracts in both shadow/direct states received the native-observed
table/function/security delta from disposable networkless PostgreSQL16. The
existing native fixture applies288 twice, checks forecast sources_ready →
reproduction_receipts_installed, compares both contracts and tests foreign-tenant
read denial and preserved-reference immutability. Authoring/query-pack/production
shape metadata are updated. The same fixture completes PDF/DOCX, proves pending
work, fails one save with a bounded typed code, checks degraded health, retries
successfully, proves payload clearing, archive history readback and required
root inclusion. Permanent facts contain no transient output locator.

Validation hypothesis: the new durable handoff could lose the requester/result,
hide an archive failure, bind the wrong source or break SQL-mode completion.
The existing three focused files cover those paths. One new source mutation
changes the requester written into the immutable audit package; the unchanged
normal round-trip assertion detects it. Existing six bounded source/package/
admission mutations remain included. No exhaustive edge-case suite was added.
Task class: high_risk_surface, focused tenant/immutable receipt/transaction proof;
no full-gate trigger or customer activation was requested.

Exact Core commands:

```bash
tools/migration/check --changed-files-file tmp/archive-slices/S03a/receipt-migration-paths.txt --json
./test.sh inventory
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js tests/documentRevisionReproductionService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js tests/documentRevisionReproductionService.test.js' ./test.sh run --suite backend_unit
node tools/agent/check-navigation.mjs
```

Authoring PASS, no findings (`receipt-migration-check.json`); inventory PASS126
managed identities/1732 test files/102 existing runners (`receipt-inventory.json`).
Plan EXECUTE; **PASS41/41**, no skip, exit0, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T160843Z-2069285-shard-backend-core.backend-unit.scheduled-297fc9f3/summary.json`.
Plan/result: `isyreport-core/tmp/archive-slices/S03a/receipt-plan.json` and
`receipt-result.json`. Navigation and scoped syntax/whitespace checks pass.
Core input files were frozen during the accepted managed run.

The real cross-repository detector/helper now also writes two audit packages,
checks idempotent replay, and reads both from cold recovered archive content.
Same real-daemon/Restic command as above, with output
`isy-backup-service/tmp/archive-slices/core-receipt-consumer.log`: **PASS1/1**, no
skip, exit0, 19.2 seconds. It observed six packages, two independent PASS jobs,
two recovered formal revisions and two recovered permanent audit receipts.
Core source SHA256 was
`e62c0349d55ed2a6e98a4d3a30fd1ec8f4b6589f717d6b8a1ae7bf908ac232de`;
cached consumer image remains
`sha256:f8d8e0e3c2b02f10e578e7d37b64be818ac09e10c751bc89875cd722b5a5ac42`.
This supplements native SQL handoff tests; its synthetic filesystem Production
Data fixture is not an actual Core DB capture. No new generic runtime/config
change was needed to support late receipt packages. README/TESTING_CONTRACT
describe the extended detector; default backup-only behavior remains selected.

The final real renderer/MinIO case also completed: **PASS1/1**, no skip, exit0,
cleanupPASS. It checks actual output through the newly added audit handoff and
archive readback, rather than inferring actual renderer evidence from a synthetic
profile. Run:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T161035Z-2123465-shard-backend-core.backend-integration.scheduled-868f50ab/summary.json`.
Plan/result: `isyreport-core/tmp/archive-slices/S03a/receipt-render-plan.json`
and `receipt-render-result.json`. Exact invocation:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_DOCX_ENGINE_IMAGE=isyreport-docx-engine-test:local-input-41c960a9fe8beb4ed5cfce24bc2529ed09547266a0d05ed2f0a2256e3a01cf1d ISY_TEST_GOTENBERG_IMAGE=gotenberg/gotenberg:8 ISY_TEST_PROFILES=worker,renderer ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentArchiveReproduction.integration.test.js ./test.sh plan --suite backend_integration
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_DOCX_ENGINE_IMAGE=isyreport-docx-engine-test:local-input-41c960a9fe8beb4ed5cfce24bc2529ed09547266a0d05ed2f0a2256e3a01cf1d ISY_TEST_GOTENBERG_IMAGE=gotenberg/gotenberg:8 ISY_TEST_PROFILES=worker,renderer ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentArchiveReproduction.integration.test.js ./test.sh run --suite backend_integration
```

No Core source/docs changed during this run. Shell sessions57145 (focused unit),
53256 (cross-repository recovery) and34322 (renderer) all ended exit0; no live test
handle remains. Final scoped syntax/whitespace and navigation checks pass.

Remaining: expired operational SQL requests/generation receipts/queue payloads,
access-event late facts and temporary physical source ownership are not yet
retired. The reference payload clears only the new outbox; this does not by
itself meet full production/history separation. Next implement governed
operational retirement with minimal command replay and permanent access facts,
then continue publication/other late facts, coherent capture, coverage/recovery,
SaaS job controls/wording, migration and final composed smoke. The original goal
remains active; no customer schema/configuration, deployment, commit, push,
production image build or existing live service was changed.

### S03b continuation — permanent access history and shared fact worker

Previous goal turn: progress (permanent generation receipts implemented and
qualified). This continuation removes the access-history prerequisite to safe
operational regeneration cleanup; it does not claim that cleanup is complete.

Implemented in Core:

- Migration289 (`tools/migration/new document_archive_access_receipts`) creates
  a forced-RLS tenant access outbox/reference with strict bounded pending keys,
  canonical source FK, immutable event identity, leased retry work and cleared
  payload after preservation. It expands only; archive-off/customer state stays
  unselected. Both executable schema states have its native-observed delta,
  plus authoring/query-pack/shape metadata.
- `documentArchiveAccessReceipt[.v1.schema.json]` owns immutable ACCESS_RECEIPT
  packages, original actor/action/purpose/role/resource/hash/time and canonical
  source/release binding. No generated output, download URL or physical storage
  address is added to the package by this adapter.
- In explicitly enabled archive mode, the existing access append operation
  stages the event instead of inserting a second permanent SQL body. The history
  reader merges captured events, verified late packages and still-pending facts,
  preserving ordering/cursors and visibility while saves retry. There is no
  historical SQL fallback. Archive-off retains its existing SQL write/read.
- `documentArchiveFactWorker` now owns the shared leased claim/append/fenced
  finalize/retry lifecycle for typed generation and access adapters. This avoids
  a third competing worker rule set. The existing reproduction worker remains
  the typed entry and delegates to it. Archive I/O is outside SQL transactions.
- Configured polling, tenant discovery, required-root enumeration and aggregate
  SaaS-facing application health include access work. Failed save is DEGRADED
  with a safe typed code, not event contents or private diagnostics; successful
  retry clears the error. Core protocol README clarifies work-item counts.

The existing native fixture now applies289 twice, checks forecast states and
both native schema deltas, delivers PDF/DOCX and checks pending access visibility,
one failed save/retry, archive readback of exact actor/hash/time, body clearing,
root coverage and tenant isolation. It proves zero new permanent SQL access
event rows. Separate normal source-loss round-trip and deliberately changed
actor mutation are included; the existing generation/source/admission mutation
checks remain. No broad edge-case matrix, dependency or new test runner.

Validation hypothesis: moving access audit writes could lose/hide delivery
evidence or break the archive-off SQL consumer; sharing the worker could regress
generation receipt finalization. Four existing focused files test those paths.
Task class: high_risk_surface (tenant audit/immutable storage); focused evidence,
no release/full-gate trigger. Core commands:

```bash
tools/migration/check --changed-files-file tmp/archive-slices/S03a/access-migration-paths.txt --json
./test.sh inventory
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js tests/documentRevisionReproductionService.test.js tests/documentRevisionEvidenceRevealService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js tests/documentRevisionReproductionService.test.js tests/documentRevisionEvidenceRevealService.test.js' ./test.sh run --suite backend_unit
node tools/agent/check-navigation.mjs
```

Authoring PASS/no findings (`access-migration-check.json`); inventory PASS126
managed identities/1732 files/102 existing runners (`access-inventory.json`).
Plan EXECUTE; **PASS55/55**, no skip, exit0, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T161745Z-2323055-shard-backend-core.backend-unit.scheduled-48c1a43d/summary.json`.
Plan/result: `isyreport-core/tmp/archive-slices/S03a/access-plan.json` and
`access-result.json`. Source/docs were frozen during execution. Navigation and
scoped syntax/whitespace checks pass. Core's adoption contract section18,
implementation map, test README and protocol README document the actual behavior.

The cross-repository real daemon/Restic detector now also saves and recovers two
access packages. Same opt-in command as earlier, output
`isy-backup-service/tmp/archive-slices/core-access-consumer.log`: **PASS1/1**,
no skip, exit0, 15.4 seconds. It observes eight packages, two independent backup
PASS results, two recovered revisions, two generation receipts and two access
receipts. Core source SHA256:
`2585f8f8e5fce506b00e7aae4cb1cd7d5a2c9e1d6f76b43500fc76ea111561cb`;
consumer image unchanged at
`sha256:f8d8e0e3c2b02f10e578e7d37b64be818ac09e10c751bc89875cd722b5a5ac42`.
The owning generic README/TESTING_CONTRACT and existing helper/detector are
updated; generic runtime/configuration did not change. Its synthetic Production
Data fixture still does not qualify an actual Core database capture or SaaS ingest.

The real renderer/MinIO delivery case completed **PASS1/1**, no skip, exit0,
cleanupPASS, because actual delivery now stages its audit through the archive
owner. Same documented explicit backend/DOCX/Gotenberg images,
`ISY_TEST_PROFILES=worker,renderer` and
`ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentArchiveReproduction.integration.test.js`
with `./test.sh plan/run --suite backend_integration`; plan EXECUTE. Run:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T161912Z-2366065-shard-backend-core.backend-integration.scheduled-eebba4c9/summary.json`.
Outputs `isyreport-core/tmp/archive-slices/S03a/access-render-plan.json` and
`access-render-result.json`. This completes the real delivery integration for
the access package/staging/shared-worker change; all its fixture/source scopes
remain as previously stated.

Final review identified a normal handoff visibility issue: listing archive first
and querying pending SQL second could miss an event if the writer committed its
package/cleared SQL between those reads. The reader now captures pending bodies
first, then lists archive packages. The writer always commits archive before
clearing SQL, so one side covers that transition. A focused test actually
publishes the event during listing, returns the earlier package-page snapshot
and models the cleared pending SQL. It proves the same event remains visible.
No broad concurrency or edge-case matrix was added.

After this ordering fix/test, the same four-file unit plan reported EXECUTE and
the same command ran once to final coherence: **PASS56/56**, no skip, exit0,
cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T162052Z-2415922-shard-backend-core.backend-unit.scheduled-68e82cf3/summary.json`.
Final plan/result: `isyreport-core/tmp/archive-slices/S03a/access-final-plan.json`
and `access-final-result.json`. This last change affects the merged history read
order, not package storage/restore or actual renderer/delivery; those successful
checks were not repeated for unrelated inputs. No Core inputs changed during
accepted managed runs. Shell sessions85686,74808,48152,12420 are all terminal
exit0. Navigation, scoped syntax and whitespace checks pass.

Next: actually retire expired reproduction request/generation/queue bodies after
verified receipt preservation and physical transient expiry. New access events
no longer require a SQL-body deletion exception, because their owner is already
the archive plus bounded pending handoff. Retain minimal command replay/root
identity and truthful EXPIRED delivery behavior. Earlier pre-cutover event bodies
remain migration work, not permission to purge history. Continue other source/
file/job split, publication/late facts, coherent capture, recovery/coverage,
SaaS job controls/accurate wording, migration and final full composed smoke.
The original goal remains active. No commit/push, production image build,
deployment, customer schema/configuration or existing service mutation occurred.

Concrete next-slice entry points from inspection: existing
`documentRevisionTransientArtifactService.expireRevisionArtifacts` already removes
temporary objects and marks requests EXPIRED, called by
`sidecarPDFworker/jobProcessor.cleanupExpiredRevisionArtifacts` using tenant
transactions. Extend/reuse it; do not introduce another physical expiry engine.
The worker queue terminal status is **finished**, not completed. Generation
receipts use `app.prevent_document_blueprint_content_mutation`; reproduction
rows have their own immutable identity trigger from migration176. A new narrowly
scoped verified-retirement exception must preserve those guards, use canonical
package roots and respect all native FK users (review requests/renditions and
Workbench queue projections also reference those tables). Access event bodies
now need no deletion in the new layout. The retained generation reference has
original command ID/digest, reproduction ID, package ID/root and source binding;
read immutable package facts for replay/expired delivery after operational rows
leave SQL. Do not reintroduce duplicate historical bodies or stub blueprints.

### S03b continuation — verified expired regeneration retirement and replay

Previous goal turn was progress (access packages/worker/history qualified).
Implemented this dependency in Core's existing expiry, archive pipeline,
reproduction replay and delivery services. No generic backup-service runtime
change or default-on feature was introduced.

Migration290 was allocated through `tools/migration/new
document_archive_reproduction_retirement`. Its new tenant-isolated cleanup job
contains only receipt identity, lease/retry/error/timestamps; the private
transaction scope contains exact backend/transaction/tenant/document/request/
receipt IDs. Source and package bodies remain in the archive. The migration
installs no deletion job automatically, activates no layout/runtime, and creates
no served RxDB shape. Both executable schema states received its native-observed
table/function/security delta; authoring, forecast and shape metadata are updated.

Actual behavior:

- Existing `expireRevisionArtifacts` remains the physical temporary-output
  remover. Archive mode stages cleanup only after marking that request EXPIRED
  in the same transaction. Already expired preserved work is also discovered by
  configured archive polling; archive-off keeps its existing path.
- `documentArchiveReproductionRetirement` claims cleanup after the permanent
  receipt is preserved, verifies the exact immutable package/root and canonical
  source outside SQL transactions, then compares original request/result
  identity, requester/digest, times, output hash/size/type, equivalence and
  profile evidence under SQL locks.
- A private SQL function independently checks selected layout, claimed/unexpired
  lease, canonical preserved root, actual server expiry, archive-bound purpose,
  finished/unleased matching job and absence of Board/review identities. The
  immutable guards admit only exact rows in its private transaction scope.
  Ordinary deletes still fail; public callers cannot read/forge the scope or
  execute the retirement operation. Native FKs remain active; there is no cascade.
- It removes expired request and generation-receipt bodies and strips the queue
  payload atomically with cleanup completion. A replicated deletion marker keeps
  original user/document/WorkOrder scope keys; the existing change publisher
  wakes the client. It removes snapshots/results/errors, so offline clients can
  receive retirement without retaining stranded jobs. Board PDF/private-field
  and review request guards remain installed in the native fixture.
- Minimal immutable references and packages retain original command/reproduction/
  queue identity. A repeat command after cleanup returns the original identity
  as EXPIRED rather than creating a new job; a changed digest conflicts. Delivery
  returns410 from the verified retired reference. Generation/access history is
  still read from the archive after SQL bodies are gone.
- Cleanup waiting/running/retrying/completed work enters the existing aggregate
  application health/SaaS feed. Failed archive verification leaves SQL bodies
  intact and reports DEGRADED with a safe code; successful retry clears it.

Review correction: the preliminary implementation removed the queue row outright.
Its focused run passed64, but source inspection confirmed this collection is
replicated and WorkOrder scope uses `data.workorder_id`. The final change keeps
the deletion marker and scope keys, clears its large payload, publishes the
existing wake and tests native Board/review queue guards. The preliminary result
is retained as scoped evidence, not substituted for the final marker behavior:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T162932Z-2654004-shard-backend-core.backend-unit.scheduled-d2e5e224/summary.json`.

Execution-manifest IDs/physical pointers stay with their existing expiry owner.
Clearing them before its object cleanup would orphan files. Source inspection
also confirmed that `manifestRetentionCleanup` protects the newest manifests
for five distinct documents. Qualifying archive-specific physical manifest
retention remains part of the source/file/job slice; this SQL-body retirement
does not prove physical Production Data separation. Do not discard those
pointers or claim manifest bytes are gone. Actual temporary output removal and
permanent audit preservation are separate from that remaining manifest work.

Validation hypothesis: expiry cleanup could delete without preserved history,
break immutable/tenant boundaries, strand replicated jobs, or lose command replay
and expired-delivery identity. The existing native journey now shortens only its
disposable delivery window, invokes real expiry, checks blocked direct deletion,
one unavailable-archive/retry, exact SQL-body removal/deletion marker, archive
readback, retained replay/410, RLS and private-function denial. One bounded source
mutation replaces the guarded retirement call with false success; the unchanged
remaining-row assertions detect it. Existing package/source/admission/actor
mutation checks and archive-off service tests remain included. No full gate or
exhaustive edge-case matrix. Task class: high_risk_surface (controlled retirement
and replicated queue boundary), with direct focused proof.

Exact Core commands:

```bash
tools/migration/check --changed-files-file tmp/archive-slices/S03a/retirement-migration-paths.txt --json
./test.sh inventory
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js tests/documentRevisionReproductionService.test.js tests/documentRevisionEvidenceRevealService.test.js tests/documentRevisionTransientArtifactService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js tests/documentRevisionReproductionService.test.js tests/documentRevisionEvidenceRevealService.test.js tests/documentRevisionTransientArtifactService.test.js' ./test.sh run --suite backend_unit
node tools/agent/check-navigation.mjs
```

Authoring PASS, no findings (`retirement-migration-check.json`); inventory PASS126
managed identities/1732 test files/102 existing runners (`retirement-inventory.json`).
Final plan EXECUTE; final **PASS64/64**, no skip, exit0, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T163447Z-2800112-shard-backend-core.backend-unit.scheduled-074a28a6/summary.json`.
Final plan/result: `isyreport-core/tmp/archive-slices/S03a/retirement-final-plan.json`
and `retirement-final-result.json`. Source/docs were frozen during the accepted
run. Scoped syntax/whitespace and navigation checks pass. Core adoption section19,
implementation map, test README and protocol README document this behavior and
the still-owned manifest pointers.

The first real renderer/MinIO case completed **FAIL0/1**, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T163625Z-2847756-shard-backend-core.backend-integration.scheduled-60e5d0f9/summary.json`.
It rendered/delivered output, then its test-only bucket-scoped artifact wrapper
lacked `removeObject` at the newly exercised expiry step. Earliest native cause:
`TypeError: store.removeObject is not a function` in
`expireRevisionArtifacts`, reached from the shared scenario. This is retained
failure evidence, not a failed or silently bypassed production deletion guard.

`documentArchiveReproduction.integration.test.js` now exposes real bucket-scoped
MinIO `removeObject` and `statObject` methods alongside its existing put/link
methods. It does not fake success or change the production client/expiry behavior.
Only the integration wrapper changed; focused64 evidence was not needlessly
rerun for that unrelated fixture input. After this repair, the same exact-image/
worker,renderer profile/target integration plan reports EXECUTE. Current output
files: `isyreport-core/tmp/archive-slices/S03a/retirement-render-final-plan.json`
and `retirement-render-final-result.json`; shell session4041 is the live handle
as of the preceding entry. It has now completed **PASS1/1**, no skip, exit0,
cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T163812Z-2901114-shard-backend-core.backend-integration.scheduled-a2fea5e9/summary.json`.
The first plan/result remain in `retirement-render-plan.json` and
`retirement-render-result.json`. Exact final real-output invocation:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_DOCX_ENGINE_IMAGE=isyreport-docx-engine-test:local-input-41c960a9fe8beb4ed5cfce24bc2529ed09547266a0d05ed2f0a2256e3a01cf1d ISY_TEST_GOTENBERG_IMAGE=gotenberg/gotenberg:8 ISY_TEST_PROFILES=worker,renderer ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentArchiveReproduction.integration.test.js ./test.sh plan --suite backend_integration
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_DOCX_ENGINE_IMAGE=isyreport-docx-engine-test:local-input-41c960a9fe8beb4ed5cfce24bc2529ed09547266a0d05ed2f0a2256e3a01cf1d ISY_TEST_GOTENBERG_IMAGE=gotenberg/gotenberg:8 ISY_TEST_PROFILES=worker,renderer ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentArchiveReproduction.integration.test.js ./test.sh run --suite backend_integration
```

This proves actual PDF/DOCX rendering/download followed by real MinIO output
deletion (stat confirms missing), native guarded SQL-body retirement and queue
deletion marker, archive-only audit readback, original expired replay/410 and
safe failure/retry on the final source. The private archive endpoint and original
review/signature facts remain controlled fixture boundaries. It still does not
qualify the whole claimed-job lifecycle, physical execution-manifest retention,
actual production DB capture, SaaS ingest/commands or customer activation.
No Core source/docs changed during accepted runs. Sessions32294,2858,97308,4041
are terminal (first/final focused exit0, first real integration exit1, repaired
real integration exit0); no test process remains live. Final scoped syntax,
whitespace and navigation checks pass.

Next required work stays within the original goal: complete archive-aware
publication/other late-fact consumers after working SQL handoff, physical source/
file/job ownership (including execution manifests), coherent production capture,
coverage/recovery/rotation, SaaS job controls and accurate work-item labels,
historical migration and the final full combined smoke. New source retirement
is not activation or a complete system verdict. No production build, customer
schema/configuration change, deployment, commit/push or existing live-service
mutation occurred. Goal remains active and no new external blocker was found.

### S03a/S03b continuation — verified transient execution-manifest ownership

Previous turn was progress (verified output expiry, SQL-body retirement and
replay). This continuation closes the retained regeneration execution-manifest
dependency instead of discarding its last physical pointer. Generic reusable
service behavior/configuration and archive-off consumers are unchanged.

Implementation:

- The existing document-worker `manifestRetentionCleanup` accepts optional,
  server-owned archive verification/status callbacks. Disabled means no archive
  table/API/credential dependency and retains ordinary 72-hour/five-document
  protection and shared-reference checks. Existing ordinary-retention tests
  remain unchanged.
- Explicit archive mode selects only a finished/unleased v2 formal regeneration,
  its matching EXPIRED output request, PRESERVED immutable receipt/source, and
  waiting/retrying cleanup identity. That qualified temporary materialization
  may expire after the output's24-hour window instead of remaining in the recent-
  document safety set or waiting72hours. Permanent source is already archived;
  ordinary/review/current jobs do not gain this exception.
- `documentArchiveManifestCleanup` verifies the immutable receipt and exact
  original queue identity outside SQL before physical removal through the
  canonical tenant-bound manifest repository. An archive404 is a verification
  failure, not permission to treat a manifest as already deleted.
- Physical deletion precedes the SQL transaction that confirms manifest expiry,
  clears its file pointers and resumes operational cleanup. Storage/verification
  failure keeps file/pointers and writes a bounded safe retry code into the
  existing cleanup job and SaaS-facing aggregate health. Successful retry clears
  the active error. No new telemetry channel or physical expiry engine exists.
- Archive polling waits while a physical manifest remains. Function-only
  migration291 (`tools/migration/new document_archive_manifest_expiry_guard`)
  independently prohibits SQL retirement before confirmed manifest expiry. It
  changes no table/client schema, performs no deletion/backfill and activates no
  runtime. The existing291 guard is appended rather than editing migration290.
  Both executable schema states use its native-observed function delta, with
  authoring/query-pack/shape metadata.

The native shared journey now writes complete manifests through the real
codec/repository, establishes normal72-hour pointers, confirms ordinary retention
and SQL waiting, exercises direct SQL guard denial before physical expiry,
fails one manifest removal/retries with visible safe health, then confirms file
absence/pointer clearing and the existing SQL/history/replay path. An ordinary
recent manifest sentinel stays retained in archive mode. Native provider ports
use a small in-memory object store; the real renderer integration supplies actual
MinIO for both manifests and output. The latter uses a bucket-scoped wrapper and
removes only its fixture keys during cleanup.

One new bounded source mutation restores recent-document protection for the
qualified archive manifest; unchanged normal-journey assertions detect the
missing cleanup. The prior source/package/admission/actor/false-retirement-success
mutation probes remain. No speculative edge-case matrix or new test runner.

Validation hypothesis: the ordinary retention set could keep historical inputs
in production indefinitely, or premature SQL retirement could orphan those
files; the exemption must preserve ordinary/shared/current references and expose
failed deletion. The existing native archive journey plus unchanged ordinary
retention file cover that boundary. Author discovery identifies the latter's
primary queue_lab suite, while the existing shared backend_unit closure also
explicitly includes that file and supports exact-file selection. The managed
planner accepted the six-file backend_unit selector (no graph/registry bypass,
new runner or mirrored SQL/retention fake). This avoids running unrelated QueueLab
features. Task class: high_risk_surface (tenant-scoped physical deletion/retention),
with focused evidence; no full-gate/release trigger.

Exact Core commands:

```bash
tools/migration/check --changed-files-file tmp/archive-slices/S03a/manifest-migration-paths.txt --json
./test.sh inventory
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js tests/documentRevisionReproductionService.test.js tests/documentRevisionEvidenceRevealService.test.js tests/documentRevisionTransientArtifactService.test.js tests/queueLabManifestRetentionCleanup.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js tests/documentRevisionReproductionService.test.js tests/documentRevisionEvidenceRevealService.test.js tests/documentRevisionTransientArtifactService.test.js tests/queueLabManifestRetentionCleanup.test.js' ./test.sh run --suite backend_unit
node tools/agent/check-navigation.mjs
```

Authoring PASS/no findings (`manifest-migration-check.json`); inventory PASS126
managed identities/1732 files/102 existing runners (`manifest-inventory.json`).
Plan EXECUTE; **PASS73/73**, no skip, exit0, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T165027Z-3239710-shard-backend-core.backend-unit.scheduled-58772a07/summary.json`.
Plan/result: `isyreport-core/tmp/archive-slices/S03a/manifest-plan.json` and
`manifest-result.json`. Core inputs were frozen during execution. Scoped syntax/
whitespace and navigation checks pass. Adoption§20, implementation map, worker/
create-document/test READMEs explain the selected source ownership and limits.

The real renderer/MinIO case completed **PASS1/1**, no skip, exit0, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T165223Z-3295139-shard-backend-core.backend-integration.scheduled-c49a5cbd/summary.json`.
Plan EXECUTE; outputs `isyreport-core/tmp/archive-slices/S03a/manifest-render-plan.json`
and `manifest-render-result.json`. Same explicit image/profile/target invocation:

```bash
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_DOCX_ENGINE_IMAGE=isyreport-docx-engine-test:local-input-41c960a9fe8beb4ed5cfce24bc2529ed09547266a0d05ed2f0a2256e3a01cf1d ISY_TEST_GOTENBERG_IMAGE=gotenberg/gotenberg:8 ISY_TEST_PROFILES=worker,renderer ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentArchiveReproduction.integration.test.js ./test.sh plan --suite backend_integration
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_DOCX_ENGINE_IMAGE=isyreport-docx-engine-test:local-input-41c960a9fe8beb4ed5cfce24bc2529ed09547266a0d05ed2f0a2256e3a01cf1d ISY_TEST_GOTENBERG_IMAGE=gotenberg/gotenberg:8 ISY_TEST_PROFILES=worker,renderer ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentArchiveReproduction.integration.test.js ./test.sh run --suite backend_integration
```

It actually stored/read sealed execution manifests in MinIO, rendered/downloaded
PDF/DOCX, expired their outputs, verified the archive-bound manifest cleanup,
confirmed manifest objects missing and pointers cleared, then completed native
SQL-body retirement/deletion markers and archived audit/history/replay. An
ordinary recent-manifest object remained present until fixture cleanup. This is
the same shared native scenario, with real object storage replacing the native
port; neither parser nor physical deletion is faked in this layer.
The archive application endpoint/original review facts remain controlled fixtures
and full worker claim/lease orchestration remains unqualified. No Core inputs
changed during accepted runs. Sessions6450 and75421 are terminal exit0; no live
test handle remains. Final scoped syntax/whitespace and navigation checks pass.

Remaining original goal: original review/blob sources and other completed-job
ownership, archive-aware publication and other late facts/readers, coherent
Production Data capture, coverage/rotation/recovery, SaaS job controls/accurate
work-item labels, existing-history migration and full combined smoke. This
regeneration-manifest boundary is not a full physical source separation verdict.
No production build, commit/push, deployment, existing customer schema/config
or live-service mutation. No external blocker; original goal remains active.

Next SaaS wording pointer found read-only: `saas-isyreport` uses `services/api`
and `apps/web` (not backend/frontend); `apps/web/src/features/backups/ArchiveStatusPanel.tsx:33`
still says “Saving released revisions.” Counts now include audit and cleanup
work, so the UI must describe archive history/work items rather than claim a
distinct-revision count. Read its AGENTS/README/baseline instructions before
changing SaaS. This discovery is not a UI implementation or validation claim.

### S01b / S05b — job-bound operator commands and accurate work labels (2026-11-10)

The prior pending command gap now has source implementation across the generic
container, Core agent and SaaS. Archive remains optional/off by default. No
customer configuration, live database, service deployment or repository ref was
changed.

- SaaS selects command version from the current authenticated observation event.
  V2 run/check/restore/cancel require its configured `production-data` or
  `revision-archive` job; whole-installation refresh alone carries null.
- New append-only migration131 adds protocol/job columns and a database binding
  constraint to commands. Existing v1 payloads and deployed migration bytes stay
  unchanged. Job identity is signed, persisted, returned by the API and included
  in operator audit. Replay/callback/cancel cannot silently change it.
- V2 schema/standard fixtures now include commands, acknowledgements and results.
  The opaque signed-message batch remains v1. Exact source manifests and Core
  vendoring were updated together, including corrected README work semantics.
- Core preserves version/job in durable acknowledgement, local command and final
  result. Local response identity is checked before success. Cancellation polling
  is limited to the running job/version. Version mismatch becomes a safe failure.
- The generic coordinator derives advertised/admitted capabilities from enabled
  operator control and its allowed commands. It previously advertised only run
  and read, hiding configured checks/restore/cancel. Restore execution now passes
  expected target/snapshot, command ID and cancellation signal to the existing
  verifier instead of ignoring the operator's selected snapshot.
- SaaS offers a job selector and uses that job's receipt targets/snapshot, with
  job context in confirmation/results. The backend remains the permission and
  binding authority. Backup-only v1 controls use their original evidence.
- Application counters say archive work: releases, immutable audit receipts and
  verified cleanup. Completed work is not a count of distinct saved revisions.
  Unknown counts, safe retry code/time and independent offsite proof remain
  visible. Existing error/correlation/metrics ingestion is preserved.

Validation hypothesis: the job could be lost between signed API command and
local execution/result, or the dashboard could select another job's snapshot.
The existing real PostgreSQL command test, Core Unix-socket journey and UI
component selection assertions cover that normal path. The Core journey also
loads one source mutant that routes archive work to production; the unchanged
journey detects it. A returned wrong-job result produces an explicit failure.
Protocol checks reject removal of the required job and wrong action capability.
No exhaustive edge-case grid or new test runner was introduced.

Task class: high_risk_surface (cross-system signed command/job authority and
file-backed migration). Core uses focused managed evidence; no Core release,
push or full-gate trigger. SaaS AGENTS.md explicitly requires its complete
`scripts/check-baseline.sh` for application/database changes; that gate owns
unique disposable images/project/volumes and does not use private/live state.

Accepted focused checks:

```bash
# isy-backup-service
npm run build
node --test tests/integration/jobs.test.mjs tests/integration/control-socket.test.mjs
# isyreport-core
./test.sh author --path backend/tests/installationAgent/payloadFixtures.test.js
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET=tests/installationAgent/payloadFixtures.test.js ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET=tests/installationAgent/payloadFixtures.test.js ./test.sh run --suite backend_unit
node tools/agent/check-navigation.mjs
# saas-isyreport (required owning baseline)
scripts/check-baseline.sh
```

Generic TypeScript compile and **PASS13/13**, no skip, exit0. Log:
`isy-backup-service/tmp/archive-slices/job-controls.log`. The scheduling/control
fixture uses the existing provider stub; it is not a new real-offsite verdict.
Core planner EXECUTE, **PASS39/39**, no skip, exit0, cleanupPASS. Native evidence:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T170354Z-3617648-shard-backend-core.backend-unit.scheduled-44cc8018/summary.json`.
Plan/result: `isyreport-core/tmp/archive-slices/S03a/job-command-plan.json` and
`job-command-result.json`. Core inputs were frozen during accepted execution.
Navigation and scoped whitespace checks passed.

SaaS first baseline retained a useful test-fixture failure: the new command
journey reused the installation of an existing freshness test, changing its
status. The command journey itself passed. Its fixture now owns a sixth
installation; no product assertion was weakened. First log:
`saas-isyreport/tmp/archive-slices/S05b/job-commands-baseline.log`.
The corrected owning baseline is recorded in
`saas-isyreport/tmp/archive-slices/S05b/job-commands-baseline-fixed.log`;
final result must be taken from the completion entry below.

Limits: the normal Core/SaaS/generic component boundaries have direct checks,
but the new job selector has component rather than a dedicated signed-command
browser-to-daemon journey. The final composed smoke is still required. This
does not qualify production capture consistency, physical original review/blob
separation, other publication/late-fact consumers, offsite coverage/retention,
existing-history migration or user recovery. Those original goal items remain
open; no external blocker and the goal remains active. Next implementation
cursor returns to S03b publication/consumer ownership and S03a original-source
separation once this owning SaaS baseline finishes.

#### Command slice completion and normal cancellation correction

The corrected SaaS baseline **PASS / exit0**. API318 passed, two existing
unrelated enrollment/scale tests skipped; frontend63 passed. Type checks,
migration131 (including repeated no-op), metrics/readiness, desktop/mobile,
Fleet authorization, deployment/tenant browser journeys, DB integration9/9,
checksum rejection/reconciliation, isolated dump/restore and restart all passed.
Final log: `saas-isyreport/tmp/archive-slices/S05b/job-commands-baseline-fixed.log`.
Its disposable project3661895 containers and volumes were confirmed absent after
cleanup. Private resources were not touched. SaaS runtime/test inputs did not
change after the accepted run; later work in this entry only changes generic
execution and documentation.

Final normal-path review exposed an additional v2 cancellation defect. Admission
accepted cancel, but the provider continued running and the command would report
FAILED instead of CANCELLED. The existing v1 runtime already had the required
behavior. The same v2 integration journey now starts a controlled long-running
provider, waits for real execution, cancels its Production Data command and
requires prompt completion, CANCELLED/code, a durable job-owned receipt and
unchanged archive history. **Red reproduced** (`job-cancel-red.log`): “cancelled
provider did not stop”, exit1. This is a normal operator journey, not an edge-case
matrix. The v2 executor now attaches termination only after it owns the serialized
job, removes that listener in finally, reports cancellation correctly and uses
the existing EvidenceStore for terminal proof. It also retains real backup/
restore receipt cursors and writes check/failure proof in the owning job store.
Read-data checks retain the existing explicit full-read policy.

The normal socket journey also runs one repository check and one full data
check across the two jobs, verifies actual provider check arguments and their
job-owned proof/cursor. The final generic commands are unchanged:

```bash
npm run build
node --test tests/integration/jobs.test.mjs tests/integration/control-socket.test.mjs
```

Both **exit0**; final **PASS13/13**, no skip, 4.23seconds. Logs:
`isy-backup-service/tmp/archive-slices/job-controls-build.log` and
`isy-backup-service/tmp/archive-slices/job-controls-final.log`.
Earlier13-pass log predates cancellation/proof correction and is superseded by
this final result. Core39-pass evidence remains applicable to unchanged Core
command code; SaaS318/63 baseline remains applicable to unchanged SaaS code.
Scoped whitespace and syntax checks pass. Contracts/README above document
command/job authority, cancellation and proof; no new runtime or test wrapper.

Next concrete S05b task: the job API already projects verification receipts,
but ArchiveStatusPanel currently shows backup/restore proof and the in-session
command result only. Add a durable latest verification display and check that a
failed verification produces visible attention after navigation/reload; select
focused status/ingestion tests and the required SaaS baseline for those edits.
This finding is retained rather than claiming the final overview is complete.
Then return to the original S03b/publication and physical source-separation work.
Full browser→SaaS→Core→daemon smoke, production capture consistency, coverage/
rotation/recovery, existing-history migration and remaining source consumers
stay open. Original goal ACTIVE; no external blocker. No commit, push, production
activation or live/customer mutation.

#### Durable verification visibility — completed in this continuation

The next bounded S05b gap identified above is now implemented. The job panel
shows latest verification kind/result/time and safe codes after navigation.
Fleet's protection verdict includes job backup status/receipt failures and job
restore/verification receipt failures, so a successful production heartbeat does
not hide failed archive verification. Newer successful verification replaces
that job's latest verification proof and clears its reason. Existing immutable
history is retained. Verification/restore proof timestamps with bounded job,
kind/result dimensions are available in Prometheus; no fabricated proof sample
is emitted when no receipt exists. Finalization metric HELP text now describes
archive work while keeping its wire/metric names.

The existing native PostgreSQL test creates an independently scoped installation,
ingests failed archive verification, checks detail/Fleet after reload and event
rebuild, then ingests a successful same-kind retry and confirms reason removal
without inventing production proof. The UI component shows successful backup
beside the failed verification; the metrics endpoint test asserts exact safe
proof samples. This directly checks the normal error/retry path, not an expanded
edge-case matrix. No new schema, dependency or runner was added for visibility.

SaaS required command `scripts/check-baseline.sh` **PASS / exit0** for the final
coherent source: **API319 passed**, two existing unrelated enrollment/scale tests
skipped; **frontend64 passed**. Types, desktop/mobile, Fleet authorization,
deployment/tenant browser journeys, migration131/no-op, DB integration9/9,
checksum admission, isolated dump/restore and restart passed. Accepted log:
`saas-isyreport/tmp/archive-slices/S05b/job-verification-baseline.log`.
Project3896327 containers and volumes were confirmed absent after gate cleanup.
Source inputs stayed frozen during the accepted run. Earlier318/63 result is
historical for the command-only state; this319/64 run supersedes it.
Generic final13/13 and Core39/39 evidence above remain the focused results for
unchanged respective runtime/test inputs. Final scoped syntax/whitespace and
Core navigation checks pass. Core adoption§21 links public/local command owners.

Current cursor returns to **S03b publication/archive consumers and S03a original
review/blob physical ownership**. Those are normal-functionality requirements,
not edge cases. Coverage/rotation/recovery, coherent Production Data capture,
existing-history migration and final full composed smoke also remain open.
The specific durable verification overview gap above is closed; full system
completion and production activation are not claimed. No external blocker;
original goal ACTIVE. No live mutation, deployment, commit or push.

### S03b — publication source after closed-review SQL retirement (2026-11-10)

Previous goal turn classified PROGRESS: separate signed job commands, normal
cancellation/check proof and durable SaaS failure/retry visibility changed source
and have accepted native/baseline evidence. This continuation implements the
next source consumer; the original complete goal remains ACTIVE.

Concrete break found: `prepareClaimedFormalPublication` joined
`document_revision`, `document_reviewer_transform` and `document_blob`, although
the archive handoff intentionally leaves those historical rows absent. Archive
release also had no FORMAL_REVISION_RELEASED delivery intent in the existing
publication outbox. This prevented a normal archived release from reaching the
customer-publication queue.

Implementation:

- `documentArchivePublicationSource.js` resolves verified release packages and
  projects the existing formal number/identity, blueprint/PDF hashes, document
  code and retained signing actor. Reference snapshots commit before archive
  reads. Nothing restores the old historical rows or allocates another number.
- The same SQL transaction that retires working-review metadata and completes
  the PRESERVED reference enqueues one existing outbox intent with four minimal
  package/root fields. It is idempotent on the existing canonical key. Legacy
  SOURCE imports do not enqueue/republish old history. No new table/migration or
  archive dependency is added to the default path.
- `isyDocsExporter` explicitly selects the configured archive client, prepares
  immutable source metadata outside the transaction and supplies it to the
  ordinary publication admission owner. That owner still locks the aggregate,
  outbox/current head, checks current customer/workflow and Board PDF identity,
  groups siblings and writes its existing protocol-v3 export queue. Roots are
  rechecked against the locked SQL references before using prepared facts.
- The archive-mode root/sibling selectors join only minimal release references
  and current operational facts. The original SQL source path remains selected
  when archive is disabled. No public envelope/provider/storage API changes.

Validation hypothesis: normal publication could lose formal/signing metadata
when review rows retire, or select a different PDF/number/actor. The existing
native archive journey now checks a durable unique publication intent for both
00/01 after retirement. A selected publication scenario uses the actual native
outbox constraints and FK retargeting, current document/job PDF pointers, real
private archive client/codec and real publication-admission/export-queue SQL.
It prohibits reads of retired formal/reviewer/blob SQL, checks number/code,
source job/hash and completion of the exact outbox, and asserts all archive I/O
runs outside transactions. It supplies an explicit publication allocator port;
the unchanged default publication tests exercise that shared allocator. One
bounded source mutant replaces the archived PDF hash; the same normal journey
rejects it with FORMAL_PUBLICATION_RENDITION_HASH_MISMATCH. No edge-case matrix,
new runner or production build.

Task class: high_risk_surface (formal-publication/tenant/source authority).
Focused managed validation bounds the source adaptation and the default path;
no Core full-gate/release trigger. Exact commands from Core:

```bash
./test.sh author --path backend/tests/documentFormalPublicationOutboxService.test.js
./test.sh author --path backend/tests/documentArchiveService.test.js
./test.sh inventory
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentFormalPublicationOutboxService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentFormalPublicationOutboxService.test.js' ./test.sh run --suite backend_unit
node --check backend/src/services/documentArchivePublicationSource.js
node --check backend/src/services/documentArchiveReleaseWorker.js
node --check backend/src/services/documentFormalPublicationOutboxService.js
node --check backend/src/services/isyDocsExporter.js
node --check backend/tests/fixtures/documentArchiveScenario.js
node --check backend/tests/documentArchiveService.test.js
node tools/agent/check-navigation.mjs
```

Author ownership MANAGED/backend_unit. Inventory/plan commands exit0; plan
EXECUTE. **PASS47/47**, no skip, exit0, cleanupPASS; exact native authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T172347Z-4188221-shard-backend-core.backend-unit.scheduled-5d29e6f6/summary.json`.
Plan/result/inventory: `isyreport-core/tmp/archive-slices/S03a/publication-plan.json`,
`publication-result.json`, `publication-inventory.txt`. Runtime/test inputs stayed
frozen during execution. Syntax, scoped whitespace and navigation checks exit0.
Adoption§22, implementation/conformance, backend/test READMEs record ownership
and the precise proof limit. No migration/route authority change was needed.

Known next normal-path dependency, found by direct source inspection:
`documentReviewRenditionService.updateTerminalSignal` still requires a retired
SQL review-artifact row, and ends in REVIEW_RENDITION_SIGNAL_CONFLICT when none
exists. Publication/acceptance completion therefore needs a typed permanent
archive terminal/lifecycle receipt, a bounded durable append stage using the
existing fact worker, and archive read integration. The existing workflow
publication proof/settlement authority must stay intact. This is not an edge
case and is not represented as a successful provider journey by the component
test. Next slice starts at that owner before claiming publication working.

The scenario's current PDF/job are controlled operational source fixtures; no
live IsyDocs provider or complete headed review/transport/settlement journey is
claimed. Original review/blob physical ownership, other publication/customer/
WorkOrder late facts/readers, production capture consistency, coverage/rotation/
recovery, existing-history migration and final full combined smoke remain open.
Earlier evidence entries describe their own source state; this47-pass run is
not a replacement claim for all older73-test or real-renderer coverage. No
external blocker. No deployment, live/customer mutation, commit or push.

### S03b — durable archive terminal signals and native completion (2026-11-10)

Previous goal turn classified PROGRESS: archive source/queue admission changed
Core source and passed47 focused tests. The dependency retained there is now
resolved at the common terminal-signal service. Original full goal stays ACTIVE.

Implementation:

- Archive-selected `updateTerminalSignal` stages a typed publication or customer
  terminal signal in the caller's existing workflow/evidence transaction. It
  requires the canonical PRESERVED release and never recreates retired review
  artifact SQL. Default archive-disabled behavior is unchanged.
- One deterministic receipt per tenant/document/revision/kind retains its first
  time. Replay checks the source and publication acceptance requirement. It
  returns no invented artifact identity. ELIGIBLE describes the lifecycle
  condition, not permission to delete physical files.
- New allocated migration292 expands only a server-private bounded handoff:
  immutable identity/preserved-reference guard, tenant/source FK closure,
  forced RLS, existing lease/retry states and at most4096 bytes of pending fact.
  The existing shared fact worker appends a schema-bound TERMINAL_RECEIPT package
  outside transactions, then clears SQL payload. Minimal references/operational
  flags remain. No served schema, backfill, live activation or file deletion.
- Provenance merges pending signals before archive reads and retains captured
  legacy terminal fields. Required production recovery roots include preserved
  terminal package roots. The current worker tenant scan/pipeline and safe
  aggregate health feed include the work; SaaS uses its existing counts/state/
  code/time fields. No business document IDs/content or new public telemetry
  schema is introduced.
- Both executable schema contracts contain the reviewed native292 table,
  function and security delta. Authoring metadata, shape predicate/query pack
  and focused fixture selection are file-backed. The temporary native generator
  remains isolated and does not write any migration ledger or customer data.

Normal-path evidence is stronger than the preceding queue-admission fixture:
its selected scenario now uses the real publication allocator and unheaded-drain
completion function for00/01, with native current document/Board PDF/export queue,
workflow-event, notification and fact tables after closed-review SQL retirement.
Only provider transport is a controlled completed-response port. Completion
commits the next current context, its original event and terminal fact together.
The test then proves first-time replay, pending/preserved provenance, archive
outage/retry and visible safe health, payload clearing, immutable references,
required roots, and forced tenant isolation. Default rendition/read/publication
and headed proof tests are selected as adjacent coverage. A single terminal
source mutant reports preservation without appending anything; the same normal
journey catches that false claim. No broad new edge-case matrix or test runner.

The first native run found a fixture defect before reaching terminal preservation:
JSON null had been stored where the existing product completion compare-and-set
requires SQL NULL. Its first causal result was REVISION_PUBLICATION_SOURCE_CONFLICT
at `isyDocsPublicationCompletion.js:123`. Saved run:
`graph-20261110T173751Z-384048-shard-backend-core.backend-unit.scheduled-384a71e9`.
78 checks passed, two new journeys failed. `terminal-result-first.json` and
`terminal-first-inspect.json` retain diagnostics; logs were read through the
managed indexed log command. Only the fixture serialization was corrected;
product safety/assertions were not relaxed. The changed fixture invalidated the
old failure normally; no force/reuse bypass.

Task class: high_risk_surface (tenant-isolated immutable fact migration and
publication/customer write authority). Focused native evidence covers the actual
changed safety boundary and adjacent default/ headed completion behavior. No
release/full-gate trigger applies. Exact Core commands:

```bash
tools/migration/new document_archive_terminal_receipts
tools/migration/check --changed-files-file tmp/archive-slices/S03a/terminal-migration-paths.txt --json
./test.sh author --path backend/tests/documentReviewRenditionService.test.js
./test.sh author --path backend/tests/documentArchiveService.test.js
./test.sh inventory
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentReviewRenditionService.test.js tests/documentFormalPublicationOutboxService.test.js tests/documentRevisionReadService.test.js tests/isyDocsPublicationCompletion.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentReviewRenditionService.test.js tests/documentFormalPublicationOutboxService.test.js tests/documentRevisionReadService.test.js tests/isyDocsPublicationCompletion.test.js' ./test.sh run --suite backend_unit
node tools/agent/check-navigation.mjs
```

Authoring exit0/no findings, selected two relevant fixture files; inventory
PASS126 managed identities/1732 test files/102 existing runners. Plan EXECUTE.
Final **PASS80/80**, no skip, exit0, cleanupPASS. Native authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T174048Z-467182-shard-backend-core.backend-unit.scheduled-dcda4690/summary.json`.
Artifacts under `isyreport-core/tmp/archive-slices/S03a/`:
`terminal-plan.json`, `terminal-result.json`, `terminal-inventory.txt`,
`terminal-migration-check.json`, `terminal-schema-generation.log`,
`reference-schema.json` (native generator, selected delta only).
The migration was applied twice in each owned native scenario; no live state.
Scoped `node --check` for changed JavaScript, JSON parsing, whitespace and
navigation checks exit0. Runtime/test inputs stayed frozen during accepted runs.
Adoption§23, implementation/conformance and backend/DB/test READMEs document the
new fact owner and precise qualification limits. No route authority change.

A concrete additional recovery risk was checked: the new package kind must be
accepted and captured by the actual generic archive service, then survive both
repository recovery and a fresh Core decode. The existing cold-recovery fixture
now writes/replays two terminal receipts per revision and verifies them after
local source loss. Commands from `isy-backup-service`:

```bash
npm run build
ISY_CORE_SOURCE_ROOT=/home/admin/isyreport/isyreport-core ISY_CORE_CONSUMER_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ARCHIVE_TEST_RESTIC=/home/admin/isyreport/isy-backup-service/tmp/archive-slices/tools/restic node --test tests/integration/archiveCoreConsumer.test.mjs
```

TypeScript compile exit0; actual daemon + two independent encrypted Restic jobs
+ cold restore + fresh read **PASS1/1**, no skip, exit0 (20seconds). Log:
`isy-backup-service/tmp/archive-slices/core-terminal-consumer.log`; build log:
`isy-backup-service/tmp/archive-slices/terminal-consumer-build.log`. It recovered
12 packages: two sources/two releases, two reproduction, two access and four
terminal receipts, with original kind/requirement/time/source identity. Production
fixture still contains only the current marker and minimal locators, no archive
body. Core source identity stayed
`b08da02f2f30e6d34eda5f3a9530673ee82e81787ee8231d97c241c1bc23cf90`;
consumer image `sha256:f8d8e0e3c2b02f10e578e7d37b64be818ac09e10c751bc89875cd722b5a5ac42`.
Generic source behavior/config/default v1 was not changed in this continuation;
only the existing cross-consumer fixture was extended. No image production build.

Current next normal-path gap: `documentAcceptanceEvidenceService.appendAcceptanceEvidence`
still selects the historical formal row (`FROM public.document_revision` near
line230). Full signed/declined/manual evidence, customer artifacts and permanent
provider/publication/WorkOrder business facts need their explicit archive
handoff/read adapters. Terminal signal time/condition does not replace that
business evidence. The real headed archive/provider customer journey remains
unqualified despite adjacent default headed proof tests passing. Original
review/blob physical ownership, production DB/file capture consistency,
coverage/rotation/recovery, existing-history migration and final combined smoke
also remain. This is useful source/terminal/recovery progress, not a full-system
or activation verdict. No external blocker; goal ACTIVE. No commit, push,
deployment, private-service or customer mutation. All known test sessions in
this entry are terminal; no yielded test handle remains.


## S03b continuation — provider acceptance source and receipts (2026-11-10)

Implemented optional v3/v4 customer result adaptation in Core. The provider poll
now snapshots a preserved release reference, commits that read transaction and
prepares full evidence plus exact signed bytes directly in an ACCEPTANCE_SOURCE
archive package. The existing locked decision transaction binds that prepared
source to the current/historical classification, current projection, terminal
signal and provider cursor; it inserts no permanent acceptance body or signed
blob in production storage. Migration293 supplies the minimal immutable leased
handoff. The shared fact worker appends ACCEPTANCE_RECEIPT, verifies signed
bytes, then clears the SQL binding payload. History/provenance merge pending
committed and preserved evidence; a prepared source alone is never shown as an
applied result. The internal signed-artifact reader returns verified bytes.
Terminal winner scope is per formal revision, so accepting00 does not block01.

Work discovery, recovery-root closure, finalization signals and safe aggregate
health include both prepared/final acceptance roots. Existing SaaS application
archive work fields carry pending/retrying/preserved counts and safe failures;
no public telemetry schema or SaaS source changed here. Customer content stays
local. An archive-preflight failure is currently a provider-poll error before a
binding exists; its durable SaaS visibility still needs explicit qualification.
Do not count it as preserved or silently assume aggregate work covers it.

The native normal-path detector uses actual publication allocation/unheaded
completion and actual provider decision/cursor functions for signed00 and
declined01 after formal/review SQL retirement. It checks replay, statuses,
provider cursor, pending and permanent evidence, exact signed bytes, safe
retry/health, payload clearing, recovery roots and forced tenant isolation.
Migration293 installs twice and its native object/function/security delta matches
both executable schema contracts. The adjacent default acceptance/provider
files protect the archive-disabled path. One bounded source mutation changes
signed bytes before verification; the normal journey rejects it. No new runner,
edge-case matrix, release gate or live provider traffic.

Three retained runs identified and corrected specific causes without weakening
product guards. All were68PASS/1FAIL, no skip, cleanupPASS:

- `graph-20261110T180040Z-1016123-shard-backend-core.backend-unit.scheduled-db6be6fc`:
  fixture used the write-side no-I/O guard for a history read. Readers use their
  ordinary archive client; prepare/finalize still use the guarded client.
- `graph-20261110T180241Z-1072897-shard-backend-core.backend-unit.scheduled-fbc9c9c6`:
  actual projection defect: missing `raw_input_blob_id:null` introduced an
  undefined required blob into signed-history availability. Corrected the
  typed read projection, retaining the exact completeness assertion.
- `graph-20261110T180457Z-1136869-shard-backend-core.backend-unit.scheduled-db3975aa`:
  the now-real00 customer decision increments technical document version;
  the01 fixture still tagged its PDF as version1. It now uses the current
  document version and the same provider/source reference as publication.
  The product stale Board PDF guard is unchanged.

Artifacts live under `isyreport-core/tmp/archive-slices/S03a/`:
`acceptance-{plan,result,inventory,migration-check}.json` (inventory is `.txt`),
first/second/third result and inspect files. Cheap migration authoring check
returned exit0/no findings and selected the two owning fixture files. Inventory
returned PASS126 managed identities/1732 test files/102 runners. Scoped syntax,
JSON/whitespace and navigation checks returned exit0. Task class:
`high_risk_surface`, due to tenant-isolated immutable evidence/decision handoff.
Focused native and default-path evidence bounds this change; no full-gate
trigger or production build is needed.

Exact Core invocations:

```bash
tools/migration/new document_archive_acceptance_receipts
tools/migration/check --changed-files-file tmp/archive-slices/S03a/acceptance-migration-paths.txt --json
./test.sh author --path backend/tests/documentArchiveService.test.js
./test.sh inventory
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentAcceptanceEvidenceService.test.js tests/isyDocsSignatureResultWorker.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentAcceptanceEvidenceService.test.js tests/isyDocsSignatureResultWorker.test.js' ./test.sh run --suite backend_unit
node tools/agent/check-navigation.mjs
```

The generic consumer fixture now also prepares/replays and cold-recovers two
provider acceptance sources/receipts and the exact signed file. Commands from
`isy-backup-service`:

```bash
npm run build
ISY_CORE_SOURCE_ROOT=/home/admin/isyreport/isyreport-core ISY_CORE_CONSUMER_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ARCHIVE_TEST_RESTIC=/home/admin/isyreport/isy-backup-service/tmp/archive-slices/tools/restic node --test tests/integration/archiveCoreConsumer.test.mjs
```

Compile exit0. Actual daemon/separate encrypted Restic jobs/cold restore/fresh
Core consumer **PASS1/1**, no skip, exit0,21seconds. It recovered16 packages,
two revisions, two reproduction receipts, two access receipts, four terminal
receipts and two full acceptance receipts; signer, decline reason and signed
bytes survived. Source hash
`2944d113d3b4769f1706f57429ccda98f054796eb8ec755ab96e78002e640ff0`;
consumer image `sha256:f8d8e0e3c2b02f10e578e7d37b64be818ac09e10c751bc89875cd722b5a5ac42`.
Logs: `isy-backup-service/tmp/archive-slices/core-acceptance-consumer.log` and
`acceptance-consumer-build.log`. Runtime sources were frozen in accepted runs.
Only the existing generic fixtures/testing description changed; generic runtime,
configs and backup-only consumers remain unchanged. The production fixture is
still current files plus minimal references, not an actual coherent Core DB dump.

Next normal-path work: authenticated signed-file HTTP/UI delivery, manual return,
permanent publication/WorkOrder workflow evidence, preflight error visibility,
then the headed archive/provider integration. Original review/blob physical
ownership, complete production DB/files capture consistency, offsite coverage/
rotation/recovery, existing-history migration and final Core/generic/SaaS/browser
smoke remain. The internal artifact reader is not user-facing delivery. These
component results do not authorize production activation. Goal ACTIVE, no
external blocker; no commit/push/deployment/customer mutation.


Final acceptance continuation verdict: **PASS69/69**, no skip, exit0,
cleanupPASS. Managed authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T180657Z-1194601-shard-backend-core.backend-unit.scheduled-c33b5df5/summary.json`.
The unchanged three-file selection above was planned as EXECUTE and passed after
the documented causes were repaired; no force, failure bypass or broad gate.
The final native scenario also proves both zero other-tenant and two own-tenant
acceptance references. Cold recovery PASS1/1 above is for the same final runtime
source (only native fixture version metadata changed afterward).

Core adoption§24, backend/DB/tests indexes, implementation/conformance and generic
testing description identify this owner and its limits. No navigation authority
or public telemetry schema changed. The slice's validated source/receipt worker
is complete; S03b as a whole is still open. Next agent starts with authenticated
signed-file HTTP/UI delivery using the verified internal reader, then manual
intake/remaining business facts and preflight error visibility. Do not recreate
permanent historical SQL/MinIO blobs to obtain a presigned URL. All test handles
from this continuation are terminal. Goal remains ACTIVE, with no external blocker.


## S03b continuation — authenticated artifact delivery and G4 (2026-11-10)

Completed the next standard-path adapter in Core. Admin entry/signature reveal
routes now select verified archive bytes under the current tenant/revision and
return private, no-store attachments with audit/hash headers. The source body
and late provider signature readers retain hash/size/membership verification;
no historical SQL or production MinIO body is recreated or used in archive mode.
Imported kernel signatures have an explicit same-archive blob path, whose full
migration qualification remains S06. The existing access handoff/worker owns
preservation and aggregate health. Archive-disabled consumers retain their
existing selected SQL/MinIO JSON signed-URL protocol.

The actual revision contract, REV-045 / REQ-046, requires automatic audit without
another purpose dialog for admin raw artifacts. The existing G4 deviation was
therefore repaired in this delivery adapter: routes assign stable download
purposes; the React action directly fetches/saves the file. Internal service
callers still provide explicit actor/role/purpose context. Recovery and audit
export keep their distinct purpose requirements. Temporary browser object URLs
are released and files do not enter persistent browser storage. Retained JSON
files are recognized by the audit header and are never mistaken for JSON URL
responses. JSON errors remain decodable, with clear archive integrity/unavailable
messages. The React best-practices skill guided the existing event handler;
no dependency or new component/runner was introduced.

A concrete normal split-origin risk was found by inspecting the authenticated
Axios base URL: the browser would hide the new receipt/download headers.
`corsProtocol.js`, the central registry, now exposes Content-Disposition and
X-Isy-Revision-Access-Event / X-Isy-Revision-Content-Hash. No allowlisted origin,
authentication, request-header or role policy changed. The existing actual HTTP
CORS detector covers that registry; no route-local CORS override was added.

Validation hypothesis: retained and signed bytes must be correct, admin/tenant
bound and automatically audited, including when the file is JSON. The smallest
credible evidence is the real HTTP/private archive reader journey, existing
role/routes/CORS checks and rendered React click tests. One deliberate signed-
byte mutation must fail before a successful receipt or file is released. The
HTTP fixture uses real package/client/evidence readers after original source
bytes are cleared, with controlled SQL reference/audit ports. Rendered tests use
controlled API responses. Neither is a full browser/native-DB qualification.

Task class: high_risk_surface (authorized tenant-scoped retained-content delivery).
No migration, storage-format, generic backup runtime or SaaS telemetry schema
changed. No standard/full gate trigger applies; no production build or deployment.
Managed source inputs stayed frozen during each accepted run.

Exact commands from Core:

```bash
./test.sh author --path backend/tests/documentRevisionEvidenceRevealService.test.js
./test.sh author --path backend/tests/documentRevisionRoutes.test.js
./test.sh author --path backend/tests/corsOriginPolicy.test.js
./test.sh author --path frontend/src/views/documentRevisions/DocumentRevisionLookup.test.jsx
./test.sh inventory
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentRevisionEvidenceRevealService.test.js tests/documentRevisionRoutes.test.js tests/corsOriginPolicy.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentRevisionEvidenceRevealService.test.js tests/documentRevisionRoutes.test.js tests/corsOriginPolicy.test.js' ./test.sh run --suite backend_unit
ISY_TEST_FRONTEND_UNIT_TARGET=src/views/documentRevisions/DocumentRevisionLookup.test.jsx ./test.sh plan --suite frontend_unit
ISY_TEST_FRONTEND_UNIT_TARGET=src/views/documentRevisions/DocumentRevisionLookup.test.jsx ./test.sh run --suite frontend_unit
node tools/agent/check-navigation.mjs
```

Authoring MANAGED; inventory PASS126 identities/1732 test files/102 runners;
planner EXECUTE. Backend **PASS62/62**, no skip, exit0, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T181503Z-1420403-shard-backend-core.backend-unit.scheduled-c24234c5/summary.json`.
Frontend **PASS28/28**, no skip, exit0, cleanupPASS:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T181553Z-1445873-shard-frontend-ui.frontend-unit.scheduled-16bdd665/summary.json`.
Earlier in this continuation the two-file backend selection passed47/47 and the
initial UI selection passed27/27. Only the concrete CORS dependency and default
JSON-as-Blob decoder/user-error projection broadened those selections. No failing
run was bypassed. Artifacts: Core `tmp/archive-slices/S03a/delivery-*` (inventory,
plan/result/first-result, frontend plan/result/first-result). Syntax, whitespace
and navigation inspection exited0. No longer test or provider/browser journey
was needed to establish this scoped adapter result; the final composed smoke
remains required for full qualification.

Owning docs: Core adoption§25, lookup contract, backend/index/API/tests/config
indexes and implementation/conformance ledger. G4 is removed from active defects
and linked to dated evidence; REQ-046 is PRESENT with explicit qualification
limits. No new document, route authority or public telemetry schema was added.
The generic repository changes in this continuation are this memory entry only.
Its previous16-package cold-recovery proof is historical evidence for the prior
source identity, not a current composed delivery/browser verdict.

Next: manual return must use the archive source and retain its original/derived
signed files outside production. Then permanent publication/WorkOrder workflow
facts and preflight failure visibility, followed by headed/provider integration.
Original review/blob physical ownership, coherent production capture, offsite
coverage/rotation/recovery, existing-history migration and final Core/generic/
SaaS/browser smoke remain required. Goal ACTIVE; no external blocker. No commit,
push, deployment or customer mutation. All test handles in this entry are terminal.


## S03b continuation — manual source/preparation (2026-11-10)

The previous delivery continuation was PROGRESS. This continuation fixes the
first concrete manual-return dependency after historical SQL retirement:
`resolveFormalSource` formerly joined old revision/transform/blob/occurrence
rows. `documentArchiveManualSource.js` now joins the minimal current projection
and preserved release reference, verifies the archive packages and projects the
same existing manual source identity. The read-only source endpoint, upload,
idempotency and preparation worker use that selected source. The retained PDF
policy chooses its exact archived blob; without PDF retention, the existing
current Board business PDF must match archived formal hash/size and current
stage/version/status. There is no history-SQL, generated-PDF or storage-owner
fallback. These bytes are for the current manual workflow, not historical
reconstruction from mutable business data.

Archive intake explicitly requires the existing FORMAL_REVISION_V3 tenant-policy
profile, returning MANUAL_ACCEPTANCE_ARCHIVE_PROFILE_REQUIRED for a Board-only
profile. Archive-off preserves both existing profiles. This changes no feature
enablement or installed tenant configuration. Capability/policy/actor, expected
identity, raw validation, idempotency, leases and artifact composition remain
with the existing manual service. Its ordinary preview/staging is still current
operational data. Final manual acceptance is not yet archive-qualified.

Focused normal-path evidence uses the actual private archive client/package
readers plus real pdf-lib/sharp. It clears original archive-source byte access,
then resolves the source, uploads/replays, claims and processes to PREPARED for
both FULL_DOCUMENT_PDF and SIGNED_PAGE_IMAGE with approved retention false/true.
Full PDF stays byte-identical; the image result has two pages and its assembly
receipt binds the original source hash. SQL and current-file ports are controlled,
not a live/native manual database. A changed PDF in each selected owner is
rejected. The retained case forbids Board reads; the unretained case verifies
current Board ownership and actual bytes. The explicit mixed-profile guard is
checked. Existing archive/manual service, artifact and contract files protect
adjacent default paths; no edge-case matrix or runner was introduced.

The shared archive fixture now accepts real approved-PDF bytes and an explicit
retention option. Its catalog determines regenerable/retained blobs from their
record roles and policy rather than a synthetic byte prefix; defaults remain
unchanged. Because this fixture is shared with native archive release/history/
retirement, the existing archive test file was selected with the three manual
files. That concrete dependency justifies its bounded native cases. No full
standard gate/release qualification trigger applies. Task class:
high_risk_surface (tenant/source-bound archived signature input).

Exact Core commands:

```bash
./test.sh author --path backend/tests/manualCustomerSignatureService.test.js
./test.sh inventory
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/manualCustomerSignatureService.test.js tests/manualCustomerSignatureArtifactService.test.js tests/manualCustomerSignatureContract.test.js tests/documentArchiveService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/manualCustomerSignatureService.test.js tests/manualCustomerSignatureArtifactService.test.js tests/manualCustomerSignatureContract.test.js tests/documentArchiveService.test.js' ./test.sh run --suite backend_unit
node --check backend/src/services/documentArchiveManualSource.js
node --check backend/src/services/manualCustomerSignatureService.js
node --check backend/tests/manualCustomerSignatureService.test.js
node tools/agent/check-navigation.mjs
```

Authoring MANAGED; inventory PASS126 identities/1732 test files/102 runners;
plan EXECUTE. **PASS53/53**, no skip, exit0, cleanupPASS,89seconds wall time.
Managed authority:
`isyreport-core/tmp/test-evidence/runs/graph-20261110T182315Z-1648776-shard-backend-core.backend-unit.scheduled-85bc2288/summary.json`.
Artifacts: Core `tmp/archive-slices/S03a/manual-source-{plan,result,result-first}.json`
and `manual-source-inventory.txt`. The first run passed; runtime/test sources
were frozen. Scoped syntax/whitespace/navigation checks exited0. No migration,
dependency, schema, generic runtime, default consumer or SaaS protocol changed.
Owning docs: Core adoption§26, manual contract/protocol/active gaps, backend/test/
config indexes and implementation/conformance. No new document/routing authority.

Concrete next write-boundary facts from current source/schema inspection:

- `commitManualAcceptanceOperation` still queries legacy terminal evidence,
  registers raw/canonical production blobs, appends legacy manual evidence and
  updates a permanent completed operation. Its source now resolves correctly,
  but these writes do not satisfy separate-archive ownership. The legacy terminal
  query is document-wide and must be scoped to the exact revision/source under
  the existing shared lock when adapted.
- A typed manual prepare/commit receipt must retain original PDF/image and
  derived PDF, source identity, assembly, uploader assertion and final attesting
  authority. Keep MANUAL_UPLOAD / UPLOADER_ASSERTED; do not use fabricated
  provider IDs. Preserve the existing native declared effect/attestation and
  first-winner guards; preparation alone is not accepted customer evidence.
- `document_manual_acceptance_evidence_fkey` is a deferred FK from the operation
  to legacy SQL evidence. `app.activate_empty_document_archive_identity_layout`
  retargets formal-revision FKs only; it does not solve this evidence FK. Use an
  append-only, native-qualified schema/adoption change; do not bypass integrity
  or edit applied migration285/219.
- Terminal operations are immutable. Signer/authority/source/assembly and staging
  fields cannot simply be cleared after preserving evidence; their checks and
  trigger require an explicit qualified retirement path. The typed archive
  kernel does not contain complete manual-operation rows, so preserving only
  its acceptance row would omit this evidence. Preserve required operation facts
  before any retirement. Status/replay/preview and bounded staging cleanup must
  keep their owners.

Next action is the manual archive write/finalization and operation-retirement
adapter, including native FK/source proof and history/delivery. Remaining
publication/WorkOrder facts, preflight SaaS error visibility, physical original
source ownership, coherent production capture, offsite coverage/rotation/recovery,
existing-history migration and final Core/generic/SaaS/browser smoke remain.
No new SaaS schema is needed for this source read; its preparation-finalization
telemetry will join the existing safe aggregate path when that work is staged.
Goal ACTIVE, no external blocker. No commit/push/deployment/customer mutation.
All known test handles from this continuation are terminal.

## S03b continuation — manual acceptance and archive recovery (2026-11-10)

Manual intake now pre-preserves original and prepared return files plus source,
assembly and uploader authority before PREPARED. The existing declared acceptance
command retains its business checks and stages an immutable binding in SQL,
without production blob/evidence insertion or archive I/O inside its transaction.
The source worker releases its claim transaction before archive I/O. Migration294
adds the private manual reference/result FK and preserves the legacy evidence FK
and default mode. READY is preparation, not accepted history or outstanding work.
PENDING is readable from its verified source until the shared worker preserves
the final receipt and clears the handoff body. Signed/raw downloads and the UI
retain explicit employee-asserted manual identity, without provider sentinels.
Finalization health counts accepted work from acceptance time; retries use the
existing safe application_archive SaaS fields. Completed operation metadata and
staging still exist: their retirement is the next dependency, not a claimed win.

Focused proof covers normal upload/prepare/accept/replay for two upload kinds and
two retention choices, archive outage/retry, source-byte mutation, exact signed/
raw readback, default adjacent behavior and rendered manual identity. Native
PostgreSQL separately proves migration294 replay/forecast/schema parity, original
and new FKs, immutable completion, rejection of READY as a result, pending-formal
reads, acceptance-time health and tenant RLS. Manual business command SQL/file
ports are controlled; full native workflow/HTTP/browser is still unqualified.
The generic cold consumer now uses manual signed00 and provider declined01;
it restores16 packages and exact manual files via two encrypted Restic jobs.
It proves no real Core database capture/source separation.

Commands (Core unless stated):

```bash
./test.sh author --path backend/tests/manualCustomerSignatureService.test.js
./test.sh author --path backend/tests/documentArchiveService.test.js
./test.sh author --path frontend/src/views/documentRevisions/DocumentRevisionLookup.test.jsx
./test.sh inventory
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/manualCustomerSignatureService.test.js tests/manualCustomerSignatureArtifactService.test.js tests/manualCustomerSignatureContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentRevisionEvidenceRevealService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/manualCustomerSignatureService.test.js tests/manualCustomerSignatureArtifactService.test.js tests/manualCustomerSignatureContract.test.js tests/documentArchiveService.test.js tests/documentRevisionReadService.test.js tests/documentRevisionEvidenceRevealService.test.js' ./test.sh run --suite backend_unit
ISY_TEST_FRONTEND_UNIT_TARGET=src/views/documentRevisions/DocumentRevisionLookup.test.jsx ./test.sh plan --suite frontend_unit
ISY_TEST_FRONTEND_UNIT_TARGET=src/views/documentRevisions/DocumentRevisionLookup.test.jsx ./test.sh run --suite frontend_unit
node tools/agent/check-navigation.mjs
# Generic repository; TypeScript compile (not a frontend production build):
npm run build
ISY_CORE_SOURCE_ROOT=/home/admin/isyreport/isyreport-core ISY_CORE_CONSUMER_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ARCHIVE_TEST_RESTIC=/home/admin/isyreport/isy-backup-service/tmp/archive-slices/tools/restic node --test tests/integration/archiveCoreConsumer.test.mjs
```

Authoring MANAGED; inventory PASS126 identities/1732 files/102 runners.
First backend attempt failed4 assertions because the explicit archive fixture
left the global terminal helper archive-disabled. Fixture configuration was
corrected, no runtime guard weakened. Next managed run PASS75/75, no skip,
cleanupPASS: `graph-20261110T183904Z-2085333-shard-backend-core.backend-unit.scheduled-8e14609a`.
After pending-read/age fixes, all75 assertions passed but managed authority
`graph-20261110T184500Z-2250908-shard-backend-core.backend-unit.scheduled-127890eb`
was FAIL because declared documentation inputs changed during execution. Do not
reuse it as PASS. A final stable-input run is required and recorded below.
Frontend PASS29/29, no skip, cleanupPASS:
`graph-20261110T183924Z-2096510-shard-frontend-ui.frontend-unit.scheduled-f143975f`.
Native migration generation/checks and scoped syntax/navigation passed.
Generic compile exit0; cold recovery PASS1/1, no skip,21seconds; frozen Core hash
`d2b2831160f10a60e5315cd672ec7b73a01091634f6ecc97eb084217989dc328`, consumer image
`sha256:f8d8e0e3c2b02f10e578e7d37b64be818ac09e10c751bc89875cd722b5a5ac42`.
Artifacts: Core `tmp/archive-slices/S03a/manual-commit-*`,
`manual-migration-check.json`, `manual-schema-generation.log`; generic
`tmp/archive-slices/core-manual-consumer.log` and `manual-consumer-build.log`.

Changed authorities: Core adoption§27, manual return protocol/storage/active gaps,
migration294/schema contracts/forecast, backend/test ownership and conformance;
generic testing contract. Generic runtime/config and SaaS protocol unchanged.
Task high_risk_surface: tenant-bound acceptance/migration. Focused component,
native constraint and recovery checks bound this slice; no full gate trigger.
Next: completed manual operation/staging retirement with preview/replay intact,
remaining permanent workflow facts and preflight error visibility. The private
reference currently needs the operation key; never delete it or bypass immutability
without a qualified retirement mechanism. Then physical review/blob source
ownership, coherent production capture/offsite coverage, migration and final
composed smoke. Goal ACTIVE. No live activation, commit, push or deployment.

Stable-input manual acceptance result: **PASS75/75**, no skip, exit0,
cleanupPASS,101seconds:
`graph-20261110T184945Z-2382943-shard-backend-core.backend-unit.scheduled-b7bebabd`.
Authority is Core `tmp/test-evidence/runs/<run-id>/summary.json`; copied result
`tmp/archive-slices/S03a/manual-commit-stable-result.json`. All manual-slice
handles are terminal. Preparation-status work starts after this accepted result;
this historical PASS does not authorize reuse for changed monitoring inputs.

## S03b/S05b continuation — preparation failures visible in SaaS (2026-11-10)

Previous manual acceptance slice is PROGRESS with accepted stable-input75/75.
This continuation closes the concrete preflight monitoring gap before a durable
acceptance handoff exists. Core migration295 adds a private, forced-tenant-RLS
latest-attempt failure table, limited to one safe code/time per tenant and
MANUAL_RETURN / PROVIDER_ACCEPTANCE pipeline. It holds no customer/document/
operation identity, bytes or archive payload. A successful preparation clears
only the same tenant/pipeline status. This is current pipeline attention, not a
history/ledger of every failed customer operation. Its absence means no recorded
latest failure, not proof that every possible operation completed.

The manual preparation service and provider archive-source adapter observe their
attempts; original errors and operation/retry ownership remain. Archive I/O stays
outside SQL status transactions. A reporting-write failure explicitly returns
DOCUMENT_ARCHIVE_PREPARATION_STATUS_FAILED. Aggregate application archive health
selects safe preparation/finalization error code/time and stays DEGRADED while
preparation attention exists. Counters still count staged archive work: a failed
preparation is not accepted history, a saved package or a queued retry. No wire
schema or new generic-container behavior is needed. Existing durable v2 agent
outbox/sequence/ingestion/fleet attention/state metrics carry it. SaaS UI wording
now covers preparation and queued work without promising an automatic retry.
Archive-off/default consumers never invoke this adapter or need this Core table.

Proof hypothesis: failed preparation must remain visible before any handoff,
without private data or fabricated work counts; success must clear only its own
pipeline. Selected existing tests exercise native migration replay/forecast/
schema parity, tenant-key mutation rejection, tenant RLS, real aggregate
failure→recovery health, safe-code-only component writes, normal manual/provider
preparation and durable agent socket/outbox delivery with DEGRADED/zero retries.
No edge-case matrix, new runner, dependency or live service was added.

Exact Core commands:

```bash
./test.sh author --path backend/tests/documentArchiveContract.test.js
./test.sh author --path backend/tests/installationAgent/payloadFixtures.test.js
./test.sh inventory
printf '%s\n' backend/db/migrations/295_document_archive_preparation_health.sql > tmp/archive-slices/S03a/preparation-health-migration-paths.txt
tools/migration/check --changed-files-file tmp/archive-slices/S03a/preparation-health-migration-paths.txt --json > tmp/archive-slices/S03a/preparation-health-migration-check.json
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/manualCustomerSignatureService.test.js tests/isyDocsSignatureResultWorker.test.js tests/installationAgent/payloadFixtures.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/manualCustomerSignatureService.test.js tests/isyDocsSignatureResultWorker.test.js tests/installationAgent/payloadFixtures.test.js' ./test.sh run --suite backend_unit
node --check backend/src/services/documentArchivePreparationHealth.js
node --check backend/src/services/manualCustomerSignatureService.js
node --check backend/src/services/isyDocsSignatureResultWorker.js
node --check backend/src/services/documentArchiveReleaseWorker.js
node tools/agent/check-navigation.mjs
# SaaS repository; required by its AGENTS.md for the changed UI/test:
scripts/check-baseline.sh > tmp/archive-preparation-baseline.log 2>&1
```

Authoring MANAGED; inventory PASS126 identities/1732 files/102 runners;
migration check no findings; plan EXECUTE; managed **PASS120/120**, no skips,
exit0,cleanupPASS,107seconds:
`graph-20261110T185532Z-2546778-shard-backend-core.backend-unit.scheduled-d7e6cba1`.
Core authority: `tmp/test-evidence/runs/<run-id>/summary.json`;
artifacts `tmp/archive-slices/S03a/preparation-health-{plan,result}.json`,
`preparation-health-migration-check.json`, `preparation-schema-generation.log`.
Native-observed migration295 table/function/security delta was merged into both
executable schema contracts. A post-test serialization cleanup restored existing
JSON property formatting; an exact parsed-JSON equality assertion showed no
content or array-order change. Copies before formatting are retained as
`preparation-before-format-schema*.json`. This historical managed PASS is not an
exact-byte reuse permission after formatting/documentation edits; no new runtime
behavior was introduced by those edits.

SaaS required baseline **PASS**,exit0:64 UI /319 API tests; two unrelated skips
(enrollment smoke and tenant-control scale) remain truthful. Browser smoke,
operator/reader browser journeys,9 database integration checks, migration replay,
backup/restore and restart passed in the gate-owned disposable Compose project.
Log: `saas-isyreport/tmp/archive-preparation-baseline.log`. No private/live SaaS
project, target configuration or customer runtime was mutated. Scoped syntax,
navigation and whitespace checks exit0. No Core full-gate trigger applies;
SaaS's owning AGENTS explicitly requires its baseline for the UI/test change.

Owning docs: Core adoption§28, backend/DB/test/agent implementation ownership;
SaaS backup control-plane contract. No new document/routing authority. Task is
high_risk_surface for private tenant-bound health/migration; completed operation/
staging retirement remains a separate preservation boundary. Goal ACTIVE.
Next: retire completed manual operation bodies and temporary raw/prepared files
with preview/status/idempotency intact, then remaining permanent workflow facts,
physical review/blob source ownership, coherent production capture and archive
exclusion, existing-history migration and final Core/generic/SaaS/browser smoke.
No activation/readiness claim, commit, push or deployment. All test handles in
this entry are terminal; there is no external blocker.

## S03b continuation — completed manual operation/staging retirement (2026-11-10)

Previous turn is PROGRESS: accepted manual capture/commit plus preparation status.
This continuation implements the missing completed-operation source boundary.
Archive-enabled manual intake now writes original/prepared temporary files to
operation-owned paths in the existing temporary bucket, recording exact object
versions. Equal bytes in another operation or permanent review/business storage
have different keys. Default blob placement and archive-off intake remain with
their original owners. Full-PDF prepared/raw roles share one pointer; image
preparation has its own prepared pointer. Preview URLs retain their original TTL.

The new manual retirement worker discovers only completed, locally PRESERVED,
expired operations. It verifies final receipt/source roots, the full original
operation witness and both permanent file roles before removing any temporary
object. It checks exact staging ownership and registered occurrence references,
then removes only the owned object versions outside SQL transactions. A leased,
tenant-bound restricted native function verifies preserved root, original witness,
expiry and completed result, then uses an exact transaction capability to clear
source/signer/authority/assembly/file/staging fields. Minimal operation/source/
result/access/idempotency identity and operational times remain; both original
legacy and new archive result FKs remain. Completed/retired rows stay immutable.
Status hydrates the same closed projection from verified archive facts. Expired
preview still returns410; permanent signature retrieval stays available. Crash
retry repeats exact object-version deletion and does not extend preview expiry.
Safe failures/retries and retired work join existing SaaS application health;
no wire or generic-container runtime change was introduced.

Migration296 adds private retirement work/scope, staging versions, retired marker,
body requirements and guarded native erasure. This is a contract-risk successor
for selected archive instances: all archive readers/writers must be upgraded
before its worker runs. Applying SQL alone activates no feature or cleanup.
Schema contracts contain only its reviewed native-observed manual operation/
new table/function/security delta. Static comparison against retained pre-slice
contracts proved every other table/function/security entry unchanged. No served
collection or dependency was added. A normal DATE decoding issue was also fixed:
manual signature dates returned by PostgreSQL as Date now retain their calendar
value instead of failing archive schema validation.

Focused hypothesis: normal completed-return retirement must preserve bytes and
status while removing the duplicate operational body; corrupted archive data
must stop deletion; a code mutant that skips the actual erasure must fail the
same normal journey. Existing native archive tests now construct committed manual
source/acceptance packages in real PostgreSQL and the private archive API, invoke
the real shared fact and retirement workers with short committed SQL callbacks,
check retry health, exact-version removal, guarded body clearing, readback/status,
410 preview, least privilege and immutable completion. Temporary storage is a
controlled version-aware port; archive I/O assertions prove no SQL transaction
is held across archive calls. Existing real PDF/image manual preparation and blob
storage tests protect both capture types, frozen retention choices and default
behavior. No edge-case matrix or new test runner was added.

Exact Core commands:

```bash
./test.sh author --path backend/tests/documentBlobStore.test.js
./test.sh author --path backend/tests/documentArchiveService.test.js
./test.sh author --path backend/tests/manualCustomerSignatureService.test.js
./test.sh inventory
printf '%s\n' backend/db/migrations/296_document_archive_manual_retirement.sql > tmp/archive-slices/S03a/manual-retirement-paths.txt
tools/migration/check --changed-files-file tmp/archive-slices/S03a/manual-retirement-paths.txt --json > tmp/archive-slices/S03a/manual-retirement-migration-check.json
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentBlobStore.test.js tests/manualCustomerSignatureService.test.js tests/manualCustomerSignatureArtifactService.test.js tests/manualCustomerSignatureContract.test.js tests/documentArchiveService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentBlobStore.test.js tests/manualCustomerSignatureService.test.js tests/manualCustomerSignatureArtifactService.test.js tests/manualCustomerSignatureContract.test.js tests/documentArchiveService.test.js' ./test.sh run --suite backend_unit
node --check backend/src/services/documentBlobStore.js
node --check backend/src/services/documentArchiveManualRetirement.js
node --check backend/src/services/documentArchiveManualReceipt.js
node --check backend/src/services/manualCustomerSignatureService.js
node --check backend/tests/fixtures/documentArchiveScenario.js
node --check backend/tests/documentArchiveService.test.js
node tools/agent/check-navigation.mjs
```

Authoring MANAGED; inventory PASS126 identities/1732 files/102 runners; migration
check no findings. Native schema generator/migration replay/shape forecast/parity
pass. Final plan EXECUTE; **PASS65/65**, no skips, exit0, cleanupPASS,110seconds:
`graph-20261110T191806Z-3182840-shard-backend-core.backend-unit.scheduled-8dd99376`.
Authority: Core `tmp/test-evidence/runs/<run-id>/summary.json`; copied result
`tmp/archive-slices/S03a/manual-retirement-final-result.json`. Syntax, navigation
and scoped whitespace checks pass. No full gate trigger: this tenant-bound
high_risk_surface has native guard/RLS/worker/mutation proof; no release or live
activation was requested. No SaaS source changed this turn, so its previous
required baseline was not repeated. Generic source/runtime/config remain unchanged.

Retained failed attempts are diagnostic, not passing evidence:

- `graph-20261110T190937Z-2944116-shard-backend-core.backend-unit.scheduled-12aac17c`:
 49PASS/15FAIL. A schema-delta merge selected the wrong observed table, omitting
 required expected-operation columns. Restored the exact native delta; a static
 scope comparison confirms no other table/function/security content changed.
- `graph-20261110T191223Z-3023653-shard-backend-core.backend-unit.scheduled-744d9fe1`:
 63PASS/2FAIL. Native fixture's existing schema-selector function shadowed its new
 archive byte Map. Renamed the byte Map; runtime unchanged.
- `graph-20261110T191518Z-3105084-shard-backend-core.backend-unit.scheduled-346adef7`:
 targeted archive file34PASS/1FAIL. New native cleanup/readback and mutant reached
 their assertions; the old later aggregate completion count lacked the new
 manual fact/retirement pair. Updated that exact count and ran the final coherent
 five-file selection above. No unrelated harness repair or ignored failure.

Artifacts: Core `tmp/archive-slices/S03a/manual-retirement-*`, including migration
check, native generation, pre-slice executable contracts, plans/results/diagnostic
logs. The synthetic generator is the existing `generate-schema.sh`; both schemas'
reviewed changes are limited to the new manual retirement objects. Owning docs:
Core adoption§29, manual return/storage/active gaps, backend/DB/test ownership and
conformance. No new routing authority. All test handles in this entry are terminal.

Deployment boundary: current target manifests grant temporaryObjects only to
CORE_RUNTIME. An optional archive activation manifest must explicitly add the
cleanup role's exact-object/version permission there. Real MinIO IAM/version
removal and full native manual command/provider/HTTP/browser composition remain
future integration qualification; controlled-port success is not that verdict.
Do not edit/apply production manifests or assume this worker qualifies capture.
Unaccepted preparations and older shared staging retain their existing policy/
migration owners; this worker never guesses they are safe to purge.

Next implementation remains the main requested architecture: permanent workflow/
WorkOrder facts and original review/blob physical source ownership, then coherent
Production Data database/files capture with archive exclusion, offsite coverage/
rotation/recovery, existing-history migration and the final composed Core/generic/
SaaS/browser smoke. New ordinary review writes still need their qualified working
storage owner; manual cleanup does not prove the old object-locked review bucket
can be purged. Goal ACTIVE; no external blocker. No commit, push, live migration,
customer mutation, deployment or feature activation was performed.

## S03a continuation — new working-review blob owner (2026-11-10)

Previous turn is PROGRESS: native completed manual retirement65/65. This
continuation fixes the first normal-path prerequisite for retiring original
review files: new blueprint/signature blobs previously still used the immutable
v1 MinIO source bucket. Optional archive mode now requires explicit
DOCUMENT_REVISION_ARCHIVE_WORKING_BUCKET on API and sidecar. No name is inferred
and no old locked source bucket is reused on a missing config/error. Startup
passively verifies existence, enabled versioning and disabled object lock; it
never provisions/unlocks/moves a bucket. Default mode keeps its v1 bucket and
original protection. Core adoption§30 supplies an environment example and a
separate application-managed manifest resource with existing role names.

The common blob store selects the working bucket for new review writes and
requires an exact working object version. Existing hash/document identity,
verified write, dedup/replay and SQL occurrence ownership are unchanged.
Blueprint input/assets/execution/manifest and reviewer signature capture use
that shared writer. Explicit manual staging and current/transient PDF/business
outputs retain their owners. Worker capture/execution clients, current source
loader, integrity and authorized job-result readers select the same bucket.
The generic write allowlist is unchanged. API/worker admission replaces v1
revision-bucket readiness only in selected archive mode; business-resource
manifest verification still applies. This introduces no SQL migration, new
package dependency, generic container behavior or default consumer obligation.

Hypothesis: new archive-selected source writes must use the cleanup-capable
working owner and exact version; a code mutant writing back to v1 must fail the
same normal write/replay journey. Missing/aliased/locked working configuration
must fail admission while disabled mode needs no new storage client. The
smallest existing common-store/contract tests cover that boundary. Blueprint,
reviewer, native archive/manual, integrity and authorized delivery files cover
direct dependencies of the changed writer/reader selection. A real MinIO file
checks unchanged v1 WORM protection versus v2 working version write/read/removal.
The source SDK changed, so the existing real generic daemon/cold consumer test
also ran once; it freezes all Core source, not an old arbitrary SDK image.
No edge-case matrix, harness rewrite, repeated full suite or production build.

Exact Core commands:

```bash
./test.sh author --path backend/tests/documentBlobStore.test.js
./test.sh author --path backend/tests/documentArchiveContract.test.js
./test.sh author --path backend/tests/documentIntegrityWorker.test.js
./test.sh author --path backend/tests/integration/documentRevisionMinioPolicy.integration.test.js
./test.sh inventory
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentBlobStore.test.js tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentBlueprintCaptureService.test.js tests/documentReviewerSignReleaseService.test.js tests/documentIntegrityWorker.test.js tests/minioSignedObjectDownload.test.js tests/manualCustomerSignatureService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentBlobStore.test.js tests/documentArchiveContract.test.js tests/documentArchiveService.test.js tests/documentBlueprintCaptureService.test.js tests/documentReviewerSignReleaseService.test.js tests/documentIntegrityWorker.test.js tests/minioSignedObjectDownload.test.js tests/manualCustomerSignatureService.test.js' ./test.sh run --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentRevisionMinioPolicy.integration.test.js ./test.sh plan --suite backend_integration
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentRevisionMinioPolicy.integration.test.js ./test.sh run --suite backend_integration
node --check backend/src/services/documentArchiveWorkingStorage.js
node --check backend/src/services/documentArchiveRuntime.js
node --check backend/src/services/documentIntegrityWorker.js
node --check backend/src/minio-routes/jobResultRoutesRuntime.js
node --check backend/src/sidecarPDFworker/main.js
node --check backend/src/sidecarPDFworker/jobProcessor.js
node --check backend/src/index.js
node tools/agent/check-navigation.mjs
# Generic repository; unchanged built generic runtime, changed frozen Core source:
ISY_CORE_SOURCE_ROOT=/home/admin/isyreport/isyreport-core ISY_CORE_CONSUMER_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ARCHIVE_TEST_RESTIC=/home/admin/isyreport/isy-backup-service/tmp/archive-slices/tools/restic node --test tests/integration/archiveCoreConsumer.test.mjs
```

Authoring MANAGED; inventory PASS126 identities/1732 test files/102 runners.
Both planners EXECUTE. Core **PASS153/153**,no skips,exit0,cleanupPASS,173seconds:
`graph-20261110T193240Z-3586544-shard-backend-core.backend-unit.scheduled-4e54dff7`.
Real MinIO **PASS2/2**,no skips,exit0,cleanupPASS,65seconds:
`graph-20261110T193240Z-3586550-shard-backend-core.backend-integration.scheduled-642d27a0`.
Both passed on first run. The isolated integration gate boots its default Core
API; its archive-enabled case calls the real admission/writer SDK against an
owned versioned/unlocked bucket. It is not a full archive-enabled API/sidecar
business journey or real least-privilege target-IAM activation proof. Test buckets,
projects and volumes were owned/disposable; no real production target was used.
Scoped syntax/navigation/whitespace checks exit0. No standard Core full-gate
trigger: the changed high_risk_surface is bounded storage selection/admission,
with common writer/mutant, native consumers and actual storage policy proof.

Generic cold recovery **PASS1/1**,no skips,exit0,21seconds:16 packages,2 jobs,
2 revisions,2 reproduction receipts,2 access receipts,4 terminal receipts,
1 provider acceptance and1 manual receipt. Frozen Core hash
`6a8e1547c5098f7433931b14302c5b1c90391655c5b3c297463b2aeafdb2731b`;
consumer image `sha256:f8d8e0e3c2b02f10e578e7d37b64be818ac09e10c751bc89875cd722b5a5ac42`.
Exact manual and provider file readback still works after cold loss/restore.
Production input is still a synthetic current marker/minimal references; this
proves no actual Core DB/files consistency or complete source exclusion.
Artifacts: Core `tmp/archive-slices/S03a/working-storage-{unit,minio}-{plan,result}.json`,
`working-storage-inventory.txt`, `working-storage-minio-tail.txt`; generic
`tmp/archive-slices/core-working-consumer.log`. Test handles are terminal.

Changed authorities: Core adoption§30 (configuration/resource example), blueprint
placement, storage contract, configuration, backend/sidecar/tests ownership and
conformance. No new document/route, schema, generic runtime or SaaS protocol was
added. No SaaS source changed, so its prior required baseline was not repeated.
No live manifest, policy, bucket, data, tenant configuration or deployment changed.

Next concrete write: physically retire obsolete working source versions after
preservation, keeping bytes with a current registered owner. Existing
`retireArchivedDocumentWorkingSource` deletes verified SQL metadata only; the
archive kernel retains exact original occurrence bucket/key/version for the new
physical worker. Normal blueprint/signature capture already holds document
share locks while registering its blobs. Cleanup must respect that shared
hash/current-owner boundary; checking only the old blob ID is insufficient when
a later operation reuses the same bucket/key/version. Do not purge the old
object-locked v1 source bucket. Then finish permanent workflow/WorkOrder facts,
coherent Production Data capture with archive exclusion, offsite coverage/
rotation/recovery, existing-history migration and final combined smoke. Goal
ACTIVE; no external blocker, commit, push, live migration or activation.

## S03a continuation — physical working-review handoff (2026-11-10)

Previous turn's concrete dependency is now implemented and passes focused native
PostgreSQL/archive and real MinIO checks. Goal remains ACTIVE; this is PROGRESS,
not a complete source-split/production-backup verdict.

Migration297 installs a server-private, forced-tenant-RLS work/receipt table bound
by native keys and guards to the matching PRESERVED release/source. Finalization
enqueues it atomically after verified SQL handoff. The new
`documentArchiveWorkingFileRetirement.js` resolves the immutable release/source,
derives exact canonical working bucket/key/version targets, reads and verifies
all their permanent archive bytes, then removes only obsolete working versions.
The current-owner check uses physical identity, not the old blob ID. A normal
new registration reusing the same version therefore keeps its file. Common
working writers hold document FOR SHARE through registration/commit; cleanup
holds the conflicting document lock through ownership checks and bounded
working MinIO deletion. Permanent archive I/O finishes before that transaction.

Retryable work keeps a safe code and its exact identity; terminal counts are
immutable. The configured pipeline and tenant discovery run cleanup without
another scheduler. Existing aggregate application_archive state/counters/error/
time and lifecycle signals carry this work into the existing Core-agent-to-SaaS
view; no wire fields or customer/path data were added. Current storage failure
cannot disappear behind a successful independent backup result. Archive-off
continues the existing path and creates no new storage client/work.

Validation hypothesis: physical cleanup could delete current files or remove
source before permanent bytes are readable. The normal00/01 native journey now
stages versioned working inputs, retires SQL, registers a new current owner of
one old version, mutates another archived blob, observes retry/DEGRADED without
any source deletion, repairs it, removes obsolete versions, preserves the owned
version and reaches READY. A second PG client confirms the source-writer lock is
blocked during deletion. A code mutant skipping the physical-owner guard must
fail specifically at the current-version assertion. The existing real MinIO
file runs this same SQL/archive journey using actual object versions and the
scoped TRANSIENT_CLEANUP adapter, alongside unchanged v1 WORM protection.

Task class: high_risk_surface (tenant-bound physical deletion and private schema).
Focused native/storage checks cover the affected guarantee; no full-gate/release
trigger or edge-case expansion. Existing managed suites were used; no new runner,
dependency, production build or live bucket/policy was needed.

Exact commands, run from Core (image is an existing cached test image):

```bash
./test.sh author --path backend/tests/documentArchiveService.test.js
./test.sh author --path backend/tests/documentBlobStore.test.js
./test.sh author --path backend/tests/integration/documentRevisionMinioPolicy.integration.test.js
./test.sh inventory
tools/migration/check --changed-files-file tmp/archive-slices/S03a/working-file-paths.txt --json
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentBlobStore.test.js tests/documentArchiveContract.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentBlobStore.test.js tests/documentArchiveContract.test.js' ./test.sh run --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentRevisionMinioPolicy.integration.test.js ./test.sh plan --suite backend_integration
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentRevisionMinioPolicy.integration.test.js ./test.sh run --suite backend_integration
node --check backend/src/services/documentArchiveWorkingFileRetirement.js
node --check backend/tests/fixtures/documentArchiveScenario.js
node --check backend/tests/integration/documentRevisionMinioPolicy.integration.test.js
node tools/agent/check-navigation.mjs
```

Authoring MANAGED; inventory PASS126 identities/1732 test files/102 runners.
Migration check no findings after correcting an initial fixture-metadata mismatch
(the blob-store file does not own a native migration fixture). Native generator
ran with297; both executable schema states add only the retirement table,
protector and associated security metadata. Delta:
`Core/tmp/archive-slices/S03a/working-file-schema-delta.json`; generator log:
`working-file-schema-generation.log`; migration check:
`working-file-migration-check.json`. These artifacts are not a customer migration.

Both planners EXECUTE. Final Core **PASS59/59**, no skips, exit0, cleanupPASS,
115seconds including setup/cleanup:
`graph-20261110T201023Z-444179-shard-backend-core.backend-unit.scheduled-411a5fad`.
Real MinIO/native SQL **PASS3/3**, no skips, exit0, cleanupPASS,38seconds execution:
`graph-20261110T200706Z-348031-shard-backend-core.backend-integration.scheduled-e7959307`.
No runtime edits followed those runs; the final unit-only edit narrowed the
mutation assertion matcher. The MinIO run's source/test inputs otherwise remain
the same. Evidence reuse remains the planner's decision.

Retained failures: initial unit58/59 and MinIO2/3 reached the final health check,
whose expected total omitted the two successful cleanup receipts (4 versus2).
The native MinIO fixture also closed its tenant-fence DB pool before object
cleanup; teardown is now deferred until the fixture's cleanup hooks finish.
The failed disposable test left its Unix fixture server listening; a bounded
inspector action closed only that test server so the failed managed run could
finish and clean its own stack. Its FAIL remains recorded at
`graph-20261110T200019Z-157130-shard-backend-core.backend-integration.scheduled-92029807`.
A second unit58/59 failed because an exact mutation error-message expectation
omitted Node's appended assertion details; an anchored message regex now checks
the intended current-owner assertion. Runtime safety guards were not weakened.
Initial unit run:
`graph-20261110T200018Z-157124-shard-backend-core.backend-unit.scheduled-19a6f88b`;
matcher run:
`graph-20261110T200706Z-348029-shard-backend-core.backend-unit.scheduled-493fb253`.
Plans/results are Core `tmp/archive-slices/S03a/working-file-*`; final accepted
unit output is `working-file-unit-accepted-result.json`, MinIO output is
`working-file-minio-final-result.json`. Test handles are terminal.

Authorities updated: Core adoption§31, blueprint/storage contracts, backend/db/
tests READMEs, implementation map and conformance; this shared plan owns the
execution record. No generic runtime or SaaS protocol/source change was needed;
their previous scoped evidence was not rerun. Final docs-only navigation/whitespace
checks follow without repeating passing runtime journeys.

Next concrete source boundary: `documentWorkOrderArchiveService.requestWorkOrderArchive`
still selects `document_revision` and an active v1 target, while plan/finalization
still selects v1 `document_archive_generation` membership. The portable
`documentArchiveWorkOrderKernel` is a legacy migration codec, not a configured
current closure consumer. Implement archive-selected WorkOrder closure against
minimal formal references and preserved terminal/signature facts, preserving the
existing aggregate allocation/terminal/convenience policy and default v1 path.
Do not claim closure works just because document archive reads work. Then finish
remaining permanent workflow/current-PDF/job owners, coherent actual Production
Data capture with no historical corpus, covering restore/rotation, existing-
history migration and final composed smoke. No external blocker, commit, push,
production migration or activation.

## S03b continuation — current WorkOrder closure (2026-11-10)

Previous turn was PROGRESS: selected working-file handoff passed59 Core/3 real
MinIO tests. Its concrete next source dependency is now implemented. Goal ACTIVE;
this remains local source/integration progress, not final architecture activation.

Migration298 installs optional private `workorder_archive_reference`: bounded
pending closure work, replay/generation identity, immutable preserved package/root,
lease/retry/error/time and current convenience timestamps. Native WorkOrder FK,
matching tenant-owner insert guard, forced tenant RLS and immutable completion
are installed together. Existing v1 WorkOrder generations require explicit
adoption; the optional mode does not restart numbering over old history. No live
schema, tenant, generation, bucket, policy or deployment was changed.

`documentArchiveWorkOrderClosure.js` and its retained JSON schema capture each
current generated member's formal head, all retained source/release references,
and preserved terminal/provider/manual/access/reproduction package roots. Open
review/release work, pending signature/unresolved decline and pending permanent
fact handoffs block request admission. The effective policy, actor/request time
and membership are permanent closure content. SQL holds that bounded body only
until verified preservation; then only minimal references/operational state stay.

The leased worker verifies every selected package/object and source/release/
terminal binding outside SQL. Completion locks WorkOrder/documents and rechecks
current member/head and captured references before clearing the body and starting
the policy-snapshotted convenience window. An audit added after the pinned
snapshot belongs to the next generation; viewing history cannot strand otherwise
unchanged closure work. Current-head/member changes remain explicit retry/
reconciliation, never a completed mismatching generation. Transient failure keeps
the same work with a safe code. Ordinary visibility has no verified window before
success and respects its stored expiry. Actual provider convenience-copy removal
and required offsite-coverage admission remain separate unfinished consumers.

The existing WorkOrder request/visibility entry points select this path only
under explicit archive configuration. Archive-off/v1 request, protection and
visibility tests retain the old path. The configured archive pipeline, tenant
discovery, required-root enumeration and existing application_archive health/
signals include aggregate work. SaaS sees the existing safe counters/state/code/
time; no protocol/schema/content/path fields were added. The archive-only reader
needs the minimal locator and archive packages, not production WorkOrder history.

Validation hypothesis: old source joins could prevent closure after document SQL
retirement, or damaged/missing signed evidence could start convenience expiry.
The normal native signed00/01 scenario now denies pending-signature admission,
checks replay, later audit, archive byte corruption/retry/health with no premature
window, repair/PRESERVED/body retirement, two generation identities, immutable
completion, tenant scope and configured pipeline. Dropping its owned disposable
WorkOrder registry still permits archive-only readback. A code mutant bypassing
permanent closure verification must fail specifically at the corruption assertion.
No speculative edge-case matrix, new runner/dependency or frontend build.

Task class: high_risk_surface (cross-source closure/tenant/private schema).
Focused native, default-path and cold-recovery evidence cover this change; no
Core standard-gate trigger applies. Commands from Core:

```bash
./test.sh author --path backend/tests/documentArchiveService.test.js
./test.sh author --path backend/tests/documentWorkOrderArchiveService.test.js
./test.sh inventory
tools/migration/check --changed-files-file tmp/archive-slices/S03a/workorder-paths.txt --json
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentWorkOrderArchiveService.test.js tests/documentArchiveContract.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentWorkOrderArchiveService.test.js tests/documentArchiveContract.test.js' ./test.sh run --suite backend_unit
node --check backend/src/services/documentArchiveWorkOrderClosure.js
node --check backend/src/services/documentWorkOrderArchiveService.js
node --check backend/src/services/documentArchiveReleaseWorker.js
node --check backend/src/services/documentArchiveRuntime.js
node --check backend/tests/fixtures/documentArchiveScenario.js
node tools/agent/check-navigation.mjs
```

Authoring MANAGED; inventory PASS126 identities/1732 files/102 runners. Migration
check no findings. Native generator with298 passed, and the copied delta for both
schema states contains only the new table/protector/security. Existing object
content and ordering were preserved after noticing the pre-existing snapshots
are not globally sorted. Artifacts: Core `tmp/archive-slices/S03a/workorder-*`,
including `workorder-schema-delta.json`, `workorder-schema-generation.log`,
`workorder-migration-check.json`, `workorder-inventory.txt`. The synthetic schema
has only prerequisites plus the relevant append-only migrations; it is not a
customer migration or full supported-predecessor release qualification.

Both planners EXECUTE. Initial managed run **FAIL51/53**, exit1, cleanupPASS:
`graph-20261110T202818Z-937616-shard-backend-core.backend-unit.scheduled-8d3fa3df`.
A fixture's cross-tenant INSERT reused a parameter as inferred UUID/text and got
42P08 before reaching its intended55000 guard. Explicit UUID casts corrected that
statement. First repaired **PASS53/53**, no skips, exit0, cleanupPASS,131seconds execution:
`graph-20261110T203135Z-1028447-shard-backend-core.backend-unit.scheduled-7dfe6cda`.
Its plan/result are `workorder-final-{plan,result}.json`. The final lock-order
review and accepted source rerun are recorded below.

The existing generic cold-recovery detector was extended for the actual new
Core codec: manual00 and provider-signed01 have one WorkOrder manifest pinning
all16 document/source/fact packages. The actual service daemon independently
backs up Production Data and Revision Archive through two encrypted Restic
repositories. After both local sources are renamed away and restored, a fresh
network-isolated Core consumer verifies the aggregate, both revisions and exact
manual/provider signed bytes without a production WorkOrder registry. Minimal
WorkOrder/revision locators remain the only archive linkage in the synthetic
Production Data source. Safe observations report17 packages,2 successful jobs;
they exclude IDs/content/paths. Generic runtime source did not change, so no
TypeScript rebuild was needed for the helper/test-only change.

Exact invocation from the backup-service repo:

```bash
node --check tests/helpers/coreArchiveConsumer.cjs
ARCHIVE_TEST_RESTIC=/home/admin/isyreport/isy-backup-service/tmp/archive-slices/tools/restic ISY_CORE_CONSUMER_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_CORE_SOURCE_ROOT=/home/admin/isyreport/isyreport-core node --test tests/integration/archiveCoreConsumer.test.mjs
```

**PASS1/1**, no skips, exit0,25seconds. Log:
`tmp/archive-slices/core-workorder-consumer.log`.
Core source SHA256 `440962be0c308ca185bacf3252d6ab49c228279a6c7a6ae4bcf7e53c62c95107`;
image `sha256:f8d8e0e3c2b02f10e578e7d37b64be818ac09e10c751bc89875cd722b5a5ac42`.
This check proves recovery of the new codec through real daemon/backup/storage;
it still uses synthetic current-file/minimal-reference Production Data, not
actual coherent Core DB/files capture or the complete real-provider/browser flow.

Authorities updated: Core adoption§32, storage, implementation/conformance and
backend/db/tests READMEs; generic README/testing scope; this shared plan. No new
route/document authority or SaaS wire change was needed. Existing SaaS baseline
was not repeated because its source/protocol did not change. Final syntax,
navigation and scoped whitespace checks pass. All test handles are terminal.

Next: finish the actual Production Data source boundary, including current
business PDF/job owners and any permanent workflow bodies, then its coherent
DB/file capture. Reuse the generic archive capture/offsite foundations rather
than building a parallel engine. Keep WorkOrder's provider convenience-copy
removal and exact offsite-coverage prerequisite explicitly open until their
consumer is adapted. Covering restore/rotation, existing-history/WorkOrder
adoption and final composed smoke are also required. Do not count today's
synthetic current-file recovery as the actual Core production-source verdict.
No external blocker, deployment, live mutation, commit or push.

Final source review aligned worker completion with request allocation's
WorkOrder → reference → document lock order, avoiding an overlapping-request
cycle. The source changed for that concrete reason, so the same scoped planner
selected EXECUTE. Final accepted **PASS53/53**, no skips, exit0,cleanupPASS,
135seconds execution:
`graph-20261110T203850Z-1228805-shard-backend-core.backend-unit.scheduled-7397b137`.
Latest plan/result: Core `tmp/archive-slices/S03a/workorder-lock-order-{plan,result}.json`.
The same exact invocations above produced the final native and cold results; no
new test surface or edge-case matrix was added. Cold recovery also reran against
that frozen final source: **PASS1/1**, no skips,exit0,26seconds,17 packages/2 jobs.
Final log `tmp/archive-slices/core-workorder-lock-order-consumer.log`; Core SHA256
`ce1a9c23d6375fc1fb79b041a35806ce7e2b8e0d8352332d7de2ef8ce0b04634`;
same cached image `sha256:f8d8e0e3c2b02f10e578e7d37b64be818ac09e10c751bc89875cd722b5a5ac42`.
No Core runtime/test input changed after these runs. Final changes are evidence/
documentation only; all handles are terminal.

Concrete next source gap confirmed by inspection:
`backend/src/services/documentRevisionTransientArtifactService.js` function
`expireEligibleReviewRenditions` selects only old
`document_review_rendition_artifact` rows. V2 retires those verified SQL rows,
so this path cannot discover their physical PDFs afterwards. Adapt output/job
retirement to preserved archive references/terminal policy while retaining any
current Board PDF/job owner. Source manifests keep the original output identity;
don't recreate historical review rows in production. This is a source-ownership
dependency before claiming actual Production Data exclusion/capture. It does
not authorize deleting current outputs or changing the old locked v1 corpus.

## S03a continuation — per-job review-PDF cleanup (2026-11-10)

Previous turn was PROGRESS: current WorkOrder closure passed53 Core assertions
and cold recovery with17 packages. The next confirmed source gap (old review SQL
expiry cannot discover PDFs after SQL retirement) is now implemented and tested.
Goal remains ACTIVE; this is not the complete Production Data boundary.

Migration299 adds `document_archive_rendition_retirement`, minimal private per-job
work bound to the matching preserved source/release. No PDF bodies, object-list
catalog or job snapshot enters this table. Native identity/completion guards,
source keys,leases,retry/time and forced tenant RLS install together. Applying SQL
activates no feature and performs no object or job-body deletion.

`documentArchiveRenditionRetirement.js` derives canonical Completed Document
job.pdf identities from original review artifacts and reviewer-transform output
occurrences. The current finalization owner enqueues those identities only after
verified SQL handoff/PRESERVED. Legacy imports/other buckets are not guessed.
The worker resolves source and durable terminal facts outside SQL, waits for all
required terminal obligations and the24-hour grace, then verifies every required
permanent reconstruction/evidence byte. Document/job locks protect current PDF/
request pointers,active jobs using that physical source,current occurrences and
retention holds. Exact live hash/size and provider version are checked before
removal; already absent caches are idempotent. Only the source-recorded per-job
PDF is deleted. Permanent archive content is never a cleanup target.

Normal WAITING (terminal/grace/current owner/hold) schedules a recheck without a
false archive failure. Real failures enter RETRY_WAIT with safe code/time and the
existing application_archive lifecycle/counters/error feed to SaaS. RETIRED is an
immutable minimal file-cleanup receipt. Existing hold placement now retains a
conflicting document share lock through commit, so a hold is not missed by the
locked deletion path. Existing job authorization precedes retirement detection;
authorized expired typed job Open/Sign returns410/REVISION_ARTIFACT_EXPIRED.
Unauthorized callers learn no retirement state. Current/permanent history access
keeps its existing permission and source owners.

Validation hypothesis: removing retired-review discovery could leak old files;
naive deletion could lose a current PDF,active source or held output. The existing
native00/01 scenario now stages canonical pointers,waits for grace,retains an
active-source consumer and current Board PDF,places/releases a hold,corrupts
permanent reconstruction bytes and observes retry/DEGRADED without deleting its
output. Repair removes obsolete outputs; advancing the current Board PDF then
permits old current-file removal while the replacement remains. Exact lease/
source identity,RLS,immutable completion,authorized expiry and archive readback
are included. A code mutant bypasses current-Board protection and must fail the
same normal journey. The existing real MinIO policy case composes working-input
version cleanup with those actual unversioned output files; its v1 WORM assertion
still passes. No speculative edge-case matrix,new runner/dependency or build.

Task class: high_risk_surface (physical deletion/tenant/current-source safety).
Focused native,default-access/expiry/hold and real storage checks bound this
change. No Core standard-gate/release trigger applies. Exact commands from Core:

```bash
./test.sh author --path backend/tests/documentArchiveService.test.js
./test.sh author --path backend/tests/documentRevisionTransientArtifactService.test.js
./test.sh author --path backend/tests/minioSignedObjectDownload.test.js
./test.sh author --path backend/tests/documentRetentionHoldService.test.js
./test.sh author --path backend/tests/integration/documentRevisionMinioPolicy.integration.test.js
./test.sh inventory
tools/migration/check --changed-files-file tmp/archive-slices/S03a/rendition-paths.txt --json
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentRevisionTransientArtifactService.test.js tests/minioSignedObjectDownload.test.js tests/documentArchiveContract.test.js tests/documentRetentionHoldService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentRevisionTransientArtifactService.test.js tests/minioSignedObjectDownload.test.js tests/documentArchiveContract.test.js tests/documentRetentionHoldService.test.js' ./test.sh run --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentRevisionMinioPolicy.integration.test.js ./test.sh plan --suite backend_integration
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentRevisionMinioPolicy.integration.test.js ./test.sh run --suite backend_integration
node --check backend/src/services/documentArchiveRenditionRetirement.js
node --check backend/src/services/documentRetentionHoldService.js
node --check backend/src/services/documentArchiveRuntime.js
node --check backend/src/services/documentArchiveReleaseWorker.js
node --check backend/src/minio-routes/jobResultRoutesRuntime.js
node --check backend/tests/fixtures/documentArchiveScenario.js
node --check backend/tests/minioSignedObjectDownload.test.js
node --check backend/tests/integration/documentRevisionMinioPolicy.integration.test.js
node tools/agent/check-navigation.mjs
```

Authoring MANAGED; inventory PASS126 identities/1732 test files/102 runners.
Migration check no findings. Generator with299 passed; copied delta in both schema
states adds only the native rendition table/protector/security, preserving all
existing objects/order. Artifacts: Core `tmp/archive-slices/S03a/rendition-*`,
including `rendition-schema-{generation.log,delta.json}` and
`rendition-migration-check.json`. Synthetic schema proof is not a customer
migration or full supported-predecessor release qualification.

Initial runs **FAIL79/81** Core and **FAIL2/3** MinIO, both exit1/cleanupPASS:
`graph-20261110T205606Z-1703155-shard-backend-core.backend-unit.scheduled-94b9e934`
and `graph-20261110T205606Z-1703160-shard-backend-core.backend-integration.scheduled-7425636b`.
The fixture staging block had been inserted twice; its second copy referenced
block-local working outside its scope. Removing that duplicate yielded
**PASS81/81** Core and **PASS3/3** MinIO:
`graph-20261110T210107Z-1846236-shard-backend-core.backend-unit.scheduled-f28259a6`
and `graph-20261110T210107Z-1846232-shard-backend-core.backend-integration.scheduled-7ec56356`.
No runtime guard was weakened. Final review then retained the contract's active-
hold safeguard and placement/deletion lock ordering. That concrete safety change
justified the final owning hold regression and native/storage rerun.

Final planners EXECUTE. **PASS84/84**, no skips,exit0,cleanupPASS,146seconds execution:
`graph-20261110T210632Z-1998679-shard-backend-core.backend-unit.scheduled-33e27912`.
Real MinIO **PASS3/3**, no skips,exit0,cleanupPASS,40seconds execution:
`graph-20261110T210632Z-1998680-shard-backend-core.backend-integration.scheduled-c3228bf1`.
Final artifacts: `rendition-hold-{unit,minio}-{plan,result}.json`. The third MinIO
case includes hold/current/active-source protection and actual PDF deletion using
scoped adapters over disposable test MinIO,not a production IAM principal/grant
qualification. No runtime/test input changed after final runs; later docs-only
updates do not justify repeating those journeys. All test handles are terminal.

Authorities updated: Core adoption§33,storage,implementation/conformance,PDF access
and backend/db/tests READMEs; this shared plan owns findings/evidence. No generic
runtime/codec/config or SaaS protocol/source changed. Their cold/SaaS baselines
were not repeated for this physical-cache change. Prior results retain their
recorded source identity; final composed recovery remains required. No deployed
bucket/policy,source/customer data,tenant config or live migration was changed.

Remaining source owners,now narrowed by actual source inspection:

- `jobProcessor.uploadPdfBufferToMinio` also writes shared final_r*.pdf aliases for
  document_review_sign (overwriteCanonical=true). This worker removes the source-
  recorded per-job PDF,not that shared alias. Resolve its current ownership before
  deleting an alias or discarding the last metadata describing it.
- `sidecarPDFworker/queue/repository.js::finalizeClaimSuccess` already removes
  snapshot/raw/pages/error in its ordinary completion path. However it deliberately
  keeps source snapshots for keepSnapshot or pdf_request_lineage-v1,which supports
  offline freshness/exact-intent replay. Do not blanket-clear terminal job data
  or describe all default jobs as retaining full historical snapshots. Establish
  the exact retained-body/replay owner and safe handoff first.
- `createDocument/manifest/manifestRetentionCleanup.js` has an archive-specific
  proof path for formal_revision_reproduction-v2. Completed review/sign manifests
  still need their own verified pin/retirement integration.
- Generated DOCX siblings are not targets of this PDF-only worker.

Core `tmp/archive-slices/S03a/rendition-next-source-notes.txt` retains these pointers.
Next implement the remaining ordinary source ownership,then qualify actual
Production Data DB/files consistency and historical-marker exclusion. WorkOrder
provider convenience removal with exact offsite coverage,covering restore/
rotation,existing-history adoption and final composed smoke stay open. Goal ACTIVE;
no external blocker,commit,push,deployment or live mutation.


## S03a continuation — avoid duplicate shared PDF output (2026-11-10)

Previous turn was PROGRESS: physical per-job review PDF retirement passed84/84
Core and3/3 real MinIO. This continuation prevents new archive-selected copies
from escaping that owner. Goal remains ACTIVE.

`jobProcessor.getCanonicalResultIfExists` returns no legacy cache in archive
selection. Its common PDF uploader suppresses shared final_r*.pdf writes, covering
normal claimed-job execution and the separate review-sign helper. Source capture
and Board publication use the per-job pointer. Archive-off retains existing
cache writes/reuse and nullable canonical result fields stay compatible. No new
configuration, dependency, migration, build or deployment.

Source inspection narrowed DOCX: its uploader is called only for formal revision
reproduction with requested_format=DOCX, already owned by reproduction expiry.
Ordinary review/sign does not produce another DOCX sibling. Existing shared aliases
remain S06 adoption; they are neither deleted nor treated as migrated here.

Validation hypothesis: a shared alias would be a second unowned history file;
changing its default behavior would regress consumers without archive selection.
The existing production-pipeline fixture calls actual storage with writeCanonical
and overwriteCanonical=true, verifies one exact per-job write/result and no alias
reads in selected mode, then verifies normal two-write/cache-reuse behavior with
archive disabled. A code mutant reintroduces the duplicate write and must trip
the same one-owner assertion. Task class: behavior_change. The smallest supported
owning suite is queue_lab; its fixed pattern rejects an exact target selector.

Exact commands from Core:

```bash
./test.sh author --path backend/tests/queueLabProductionPipeline.test.js
./test.sh inventory
node --check backend/src/sidecarPDFworker/jobProcessor.js
node --check backend/tests/queueLabProductionPipeline.test.js
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET=tests/queueLabProductionPipeline.test.js ./test.sh plan --suite queue_lab
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET=tests/queueLabProductionPipeline.test.js ./test.sh run --suite queue_lab
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ./test.sh plan --suite queue_lab
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ./test.sh run --suite queue_lab
```

Authoring MANAGED; inventory PASS126 identities/1732 files/102 runners. Syntax
checks exit0. Initial selected run FAILED before executing tests: exact targets
cannot be combined with the suite's fixed pattern. Retained evidence:
`graph-20261110T212324Z-2463096-shard-document-generation.queue-lab.scheduled-d27c1073`.
Owning planner EXECUTE; final **PASS270/270**, no skips,exit0,cleanupPASS:
`graph-20261110T212403Z-2479829-shard-document-generation.queue-lab.scheduled-2355e915`.
Artifacts: Core `tmp/archive-slices/S03a/copy-{inventory.txt,plan.json,result.json}`
and `copy-owning-{plan,result}.json`. No runtime inputs changed after the passing
run; later documentation does not justify repeating it. No broader gate trigger.

Authorities: adoption§34,worker/tests READMEs,implementation/conformance and this
memory. Generic container/SaaS source unchanged; their baselines are not claimed
source-current composed recovery. Next: obsolete review/sign execution manifest
handoff and retained replay-source ownership, then actual coherent Production
Data capture/exclusion. Existing aliases, offsite covering recovery/rotation,
provider convenience removal, adoption and final composed smoke remain open.
No external blocker, commit, push, deployment or live mutation.


## S03a continuation — review/sign manifest retirement (2026-11-10)

Previous continuation was PROGRESS: selected worker PDF output has one physical
owner, with PASS270/270. This continuation resolves the next confirmed temporary
file owner without a new table/runner/config/dependency. Goal remains ACTIVE.

`createDocument/manifest/manifestRetentionCleanup.js` now owns a scoped preserved-
review handoff. The existing leased `documentArchiveRenditionRetirement` worker
calls it only after permanent archive closure/required-byte verification, durable
publication/acceptance facts,24-hour grace,hold/current/active-reference checks.
It retains the source document and queue locks. The helper requires a finished/
unleased queue job, validates canonical tenant/hash pointer and full decoded
manifest job identity, retains a manifest shared with another unexpired job,
then removes the temporary object and clears its pointer/expiry fields. An already
missing temporary file is idempotent. The job data/replay source is unchanged.

The ordinary scheduled selector excludes assigned rendition work, so its age/
recent-document rule cannot bypass that owner's pins. Other/default jobs and
regeneration expiry keep their existing paths. Failure retains canonical pointers
and the same leased cleanup job in RETRY_WAIT; safe error/time flow through the
existing application_archive/SaaS feed. Success clears the active error. No new
SaaS protocol or UI was needed for this cleanup stage. A rollback after physical
removal can retry using the retained pointer and missing-file behavior.

Validation hypothesis: SQL/PDF handoff previously left recent execution manifests
(and their frozen inputs) in production indefinitely. The existing native00/01
journey now writes complete validated per-job manifests through the real codec/
repository, exercises current/scheduled-owner retention, corrupt permanent bytes,
manifest-provider failure with durable pointer/safe DEGRADED health,repair/removal,
empty pointers and physical absence while current/permanent content remains.
A code mutant bypasses the entire handoff; with only provider-failure injection
omitted, that same normal physical-absence assertion catches the leftover file.
The real MinIO policy fixture now also supplies actual manifest object storage,
composing working-version,review-PDF and manifest cleanup. It still proves v1 WORM
behavior separately. Canonical repository/scoped disposable stores over test
MinIO are not deployment IAM qualification.

Task class: high_risk_surface (physical deletion/current/tenant source authority).
Focused native/real-storage proof and the owning default manifest-retention suite
bound the changed behavior. No full standard-gate/release trigger applies.
Exact commands from Core:

```bash
./test.sh author --path backend/tests/documentArchiveService.test.js
./test.sh author --path backend/tests/integration/documentRevisionMinioPolicy.integration.test.js
./test.sh inventory
node --check backend/src/createDocument/manifest/manifestRetentionCleanup.js
node --check backend/src/services/documentArchiveRenditionRetirement.js
node --check backend/tests/fixtures/documentArchiveScenario.js
node --check backend/tests/documentArchiveService.test.js
node --check backend/tests/integration/documentRevisionMinioPolicy.integration.test.js
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET=tests/documentArchiveService.test.js ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET=tests/documentArchiveService.test.js ./test.sh run --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js tests/documentRevisionTransientArtifactService.test.js' ./test.sh plan --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_UNIT_TARGET='tests/documentArchiveService.test.js tests/documentArchiveContract.test.js tests/documentRevisionTransientArtifactService.test.js' ./test.sh run --suite backend_unit
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentRevisionMinioPolicy.integration.test.js ./test.sh plan --suite backend_integration
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ISY_TEST_BACKEND_INTEGRATION_TARGET=tests/integration/documentRevisionMinioPolicy.integration.test.js ./test.sh run --suite backend_integration
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ./test.sh plan --suite queue_lab
ISY_TEST_BACKEND_IMAGE=isyreport-backend-test:local-input-d14dda59282ae350c3e8b70003872222bc359687e7caf7f5303c0e0d7f5b226e ./test.sh run --suite queue_lab
node tools/agent/check-navigation.mjs
```

Authoring MANAGED for both owning test files; the existing scenario helper is a
fixture,not a new test/runner identity. Inventory PASS126 identities/1732 files/
102 runners. Syntax/navigation exit0. No native schema shape changed.
Red reproducer **FAIL40/41**, no skips,exit1,cleanupPASS:
`graph-20261110T212902Z-2618320-shard-backend-core.backend-unit.scheduled-a368d261`.
Only failure: Missing expected rejection / retired review manifest must leave
physical production storage. The existing worker had reported retirement while
that actual temporary file remained. No safety assertion was weakened.

Final planners EXECUTE, all handles terminal:

- Core **PASS58/58**, no skips,exit0,cleanupPASS:
  `graph-20261110T213451Z-2779969-shard-backend-core.backend-unit.scheduled-1e56287b`.
- Real MinIO **PASS3/3**, no skips,exit0,cleanupPASS:
  `graph-20261110T213451Z-2779972-shard-backend-core.backend-integration.scheduled-af26fea6`.
- Default/manifest owning suite **PASS270/270**, no skips,exit0,cleanupPASS:
  `graph-20261110T213450Z-2779973-shard-document-generation.queue-lab.scheduled-2467a3ac`.

Core artifacts: `tmp/archive-slices/S03a/review-manifest-*`, including red/final
plans/results,inventory and navigation. Final runtime/test source stayed stable
through these runs; subsequent changes are documentation only. No broader suite,
production build or speculative edge-case matrix was run.

Authorities updated: adoption§35 and narrowed§33/34,createDocument/worker/tests
READMEs,implementation/conformance and this single memory. Corrected stale S03c/
S03e/S04a/S05a status summaries and the old S02c execution cursor using already
recorded scoped proof; none is promoted to full end-to-end PASS. Generic/SaaS
source was unchanged, so their earlier baselines were not repeated or claimed
as final source-current composed recovery. No commit,push,deployment,customer
migration,live data/bucket/policy or tenant activation was performed.

Next: retained replay-source/job bodies. Ordinary finalization already removes
snapshot/raw/pages/error; keepSnapshot and pdf_request_lineage-v1 deliberately
retain exact source for offline freshness/replay. Migration259 protects lineage,
snapshot,source_versions,publication and owner/kind fields against mutation.
Do not blanket-clear them or work around the native guard. Establish verified
permanent ownership plus a minimal replay/deletion-marker path before retirement.
Then implement/qualify actual coherent Production Data PostgreSQL/files capture
and historical-marker exclusion. Covering restore/rotation,provider convenience
removal,old shared-alias/locked-history adoption and final composed smoke remain
open. No external blocker. Goal ACTIVE.
