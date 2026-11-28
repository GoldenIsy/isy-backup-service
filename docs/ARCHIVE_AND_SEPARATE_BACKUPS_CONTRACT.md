# Local archive and separate backup jobs

Status
- Date: 2026-11-11.
- State: local implementation complete; normal devbranch qualification PASS.
  The shared implementation memory owns scoped results. Production activation
  and release/provider qualification were not performed.
- Authority: the user's November 10 decision to separate Production Data and
  Revision Archive, keep the local archive readable, and make its encrypted
  offsite backup mandatory when archive support is enabled. Archive support is
  an optional, default-off feature of the reusable service. This document owns
  that extension; it does not make every consumer an archive user.
- Parents: [service README](../README.md), [product contract](../BACKUP_SERVICE_CONTRACT.md),
  [implementation contract](../IMPLEMENTATION_CONTRACT.md), and
  [testing contract](../TESTING_CONTRACT.md).
- Consumer: [IsyReport adoption contract](../../isyreport-core/docs/revision-system/ARCHIVE_BACKUP_EXTENSION_CONTRACT.md).
  IsyDocs adoption requires its own product mapping before activation.

## 1. Purpose and precedence

### Tenant purge recovery protocol, local extension (2026-11-25)

Core's [GC requirements](../../isyreport-core/docs/DATA_LIFECYCLE_AND_CLEANUP_CONTRACT.md#11-garbage-collection-and-tenant-purge)
add durable recovery protection, independently of permanent archive retention.
Local provider support does not admit Core customer disposal or activate a target.

The existing authenticated tenant application socket accepts:

- `POST /v1/tenants/:tenant/purge-protections` with closed schema
  `isy.backup.purge-protection-request/v1`, `operation_id`, `target_id`, exact
  `snapshot_id`, and `coverage`. Coverage contains exactly `tenant_id`,
  `deletion_id`, `source_incarnation`, `inventory_sha256`.
- `POST /v1/tenants/:tenant/purge-protections/:operation/complete` with closed
  schema `isy.backup.purge-completion/v1` and immutable `purge_completed_at`.
- The same reservation route accepts `isy.backup.purge-ensure/v1` with
  `operation_id`, `target_id`, `coverage`. It reuses exact verified protected
  coverage or returns `isy.backup.purge-waiting/v1` and coalesces a wake through
  the existing Production Data scheduler. That point receives restore testing
  even when the general restore interval has not elapsed. The Production Data
  job must enable `restore_test.enabled` with working native restore tooling;
  disabling verification leaves destruction waiting for proof.
- `isy.backup.purge-replace/v1` on the reservation route adds
  `expected_snapshot_id` to the ordinary reservation fields. Under the existing
  mutation lock, verify equivalent coverage then fsync the replacement. Keep
  the predecessor as a dependency through the same completion deadline, so an
  interrupted Core acknowledgement retains both usable proofs.
- `POST /v1/tenants/:tenant/purge-protections/:operation/cancel` accepts
  `isy.backup.purge-cancel/v1` and `coverage`. Core must first commit its native
  zero-effect cancellation. A durable provider cancellation tombstone serializes
  with reservation, including lost reservation acknowledgements. Destructive
  partial operations cannot invoke that Core cancellation transition.

Reservation requires a configured mandatory Production Data target, an owned
immutable encrypted point, the exact coverage in its quiesced/resumed capture
manifest, and the latest successful matching-config restore verification of that
point. Archive-enabled sources also require explicit archive requirements and a
restore-verified covering archive point. Reservation pins that exact dependency,
even after a newer covering archive becomes the ordinary archive rotation owner.
Client, tenant, operation, configuration, repository and coverage mismatches fail
closed. Repeating an identical request replays its durable response.

Protection is fsynced atomically under existing job mutation locks in
`production-data/purge-protections.json`. Unfinished operations have no expiry;
pause, worker lease loss and process restart cannot release them. Completion
sets `recoverable_until` at least 30 elapsed days after the accepted completion,
and at least 30 days after provider acknowledgement. Lost completion responses
replay the original deadline. Every dependent operation must expire before a
shared point can rotate. Normal retention and supported explicit forget
(including abbreviated Production Data selectors) enforce these holds.
Malformed state blocks deletion. Equivalent replacement and zero-effect
cancellation use the guarded durable transitions above; neither releases
protection for a partially purged source.

`consistency.tenant_purge_references: true` opts Production Data capture into
`/v1/captures/tenant-purge-references` while the source is paused. The application
must return schema `isy.backup.tenant-purge-requirements/v3`, matching
`capture_id`, at most 1024 exact coverage records in `requirements`, their complete
hash-bound `inventories`, and bounded `blocked` metadata. Inventories bind native
SQL row counts/hashes and every owned object payload version/delete marker,
including the current-version identity. Unknown ownership or schema drift grants
no coverage. The private `POST /v1/captures/tenant-purge-object` port accepts only
an exact inventory-bound tenant/bucket/key/version/hash while that capture is
paused. Credentials are never recorded in the manifest.

Before resumption the provider captures each distinct payload once into
content-addressed `tenant-recovery/objects/<content-sha256>` files and stores each
full inventory at `tenant-recovery/<inventory-sha256>/inventory.json`. Artifact
schema is `isy.backup.tenant-recovery-capture/v2`. Core batches sealed operations
within 32 MiB inventory metadata and 1 GiB distinct payload bytes per point;
excess operations wait for a later point. Payload hashes deduplicate across
tenants and versions, while each exact source identity remains in its inventory.
It checks lengths and original byte hashes; markers remain recovery metadata.
The encrypted point includes these files and the captured PostgreSQL source.
Restoration independently verifies the inventory and original file hashes from
the point, without consulting live source storage. It preserves original version
identities in metadata; later restoration to S3 must map those identities to new
versions, rather than claiming it can assign the old server's version IDs.
Native PostgreSQL restore additionally installs constraints and verifies each
captured tenant relation's typed row multiset hash/count in a fresh database.
A `backup_excluded: true` dataset retains its original source count/hash for
complete purge planning, while recovery requires zero restored rows. This flag
must exactly match `excluded_table_data` in the saved PostgreSQL capture
manifest; a claimed exemption without that capture selection fails. Core uses
its existing eleven-table RecordCollector exclusion manifest, including
populated temporary windows/keys. Retained protected and business datasets
still require their original full row multiset. No dataset is omitted from
Core's catalog-completeness check to make a restore pass.
An ordinary verifier with CREATEDB owns that disposable database. Its private
verification transaction temporarily disables RLS on the captured tables and
rolls back afterwards, preserving restored RLS metadata. The production source
is never changed; no SUPERUSER/BYPASSRLS verifier grant is required.
Per-tenant restore evidence distinguishes `sql_verified` from object-only
verification; the protection response includes both `sql_verified` and
`object_versions_verified`. Core requires actual SQL proof before destruction.
Required source capture finishes and writes resume before offsite upload.
Missing/invalid support fails capture and still attempts write resumption.
Core's default-off automatic consumer has disposable composed qualification:
actual scheduler-driven independent S3 backup, fresh-point SQL/version restore,
interrupted purge/resumption, immutable completion ACK and independent recovery
after the source object store is removed. This local result grants no target
activation; leave the option unset on existing deployments until their owning
rollout is authorized.

Responses expose target type explicitly. Filesystem fixtures prove encrypted
rotation/restore behavior, not independent offsite admission. The application
must qualify its actual SQL/object closure, native restore and independent
target before destruction. The execution record below the provider plan owns
local test results; no production or devbranch backup activation is implied.

Backup-only v2 services can explicitly enable `tenant_purge_api` with
`enabled: true`, an absolute private `socket`, and `clients` entries containing
`id`, private `token_file`, and authorized `tenants`. It uses the same tenant
bearer authorization, job scheduler and protection ledger, and exposes only the
purge routes above. It creates no permanent archive corpus or archive job;
archive routes return `ARCHIVE_DISABLED`. The option defaults absent/OFF.
Archive-enabled services already expose these routes on their existing socket
and must not also enable `tenant_purge_api`. Core reuses its existing application
socket/token settings for either mode. No credentials are duplicated in source.

One reusable container can optionally manage a readable permanent local archive
and its separate backup alongside normal production backup. It is not a
product-specific revision allocator or approval engine. Applications authorize
users and supply complete sealed
content; the service stores, verifies, reads, protects and recovers that content.

### 1.1 Optional capability and configuration activation

Archive support is OFF by default. In v2, an absent `archive` configuration or
explicit `archive.enabled: false` selects normal backup operation. Only an
explicit `archive.enabled: true` enables archive storage, application APIs,
archive backup/recovery and archive monitoring. When enabled, the configured
archive job and its encrypted offsite target are mandatory; optional capability
does not mean optional protection for an archive that is in use.

Backup-only deployments, including IsyDocs unless it separately opts in, MUST
continue using their configured sources, repositories, schedules, commands and
verification without a new archive dependency. Existing v1 configs require no
conversion, archive flag, path change or new volume/secret. A v2 backup-only
config likewise requires no archive job, namespace, credentials, source split
or archive migration; its configured data remains governed by that consumer's
normal backup contract. The source separation in section 3 applies only to
archive-enabled consumers.

With archive disabled the runtime must not create archive directories, open an
archive listener, advertise archive capabilities, schedule its backup/restore
jobs, request its secrets or emit missing-archive alerts. Enabled archives
validate every required input before activation. A revision-archive job or
archive-only settings while disabled (including an omitted activation flag)
are a configuration error,
not an implicitly enabled feature or silently ignored intent.

Provide documented backup-only and archive-enabled configuration examples when
implementing S01a. Their conceptual switch is:

```yaml
# Target v2 configuration excerpts, not complete or executable v1 configs.
# Backup-only consumer: archive may also be omitted entirely.
archive:
  enabled: false
```

```yaml
# Explicit archive consumer: remaining required archive/job settings must exist.
archive:
  enabled: true
```

Enabling the feature does not migrate existing data automatically. Disabling
does not delete local archive content, offsite history or recovery material.
A consumer already depending on archive references needs an explicit safe
transition; a flag change cannot make those references part of normal production
backup again. Core opts in under its adoption contract; other products keep
their previous configuration and behavior.

For the new explicit v2 configuration, this extension supersedes the v1
single capture set/schedule, read-only-source-only restriction for the archive
store, and absence of an application archive interface. Existing encryption,
credential isolation, external absence detection and isolated recovery rules
remain binding. The writable archive volume is the only new primary-data write
boundary; production sources remain read-only. V1 deployments retain their
declared behavior until a file-backed migration and explicit cutover. There is
no silent v1-to-v2 conversion, invented alias, or changed meaning of a v1 PASS.

This is a contract and implementation plan, not permission to deploy, move or
delete data, change credentials, or activate customer storage.

## 2. Agreed architecture

The following topology applies when `archive.enabled: true`. Normal backup-only
operation keeps its existing source-to-backup flow without the archive components.

```mermaid
flowchart TB
  App[Application: approval and tenant permissions]
  Prod[Production data: current work and archive references]
  subgraph Service[Reusable backup and archive container]
    API[Private archive save / list / read / recovery interface]
    Local[Permanent local archive: readable content and history catalog]
    P[Independent Production Data job]
    A[Independent Revision Archive job]
    API --> Local
    Local --> A
  end
  App --> Prod
  App --> API
  Prod --> P
  P --> PR[Encrypted offsite repository: Production Data]
  A --> AR[Encrypted offsite repository: Revision Archive]
  AR --> Q[Isolated verified recovery]
  Q --> API
```

The two jobs share the image and service framework, not a Restic repository,
capture set, retention command, freshness timestamp or success verdict.
One configured v2 service process manages both jobs; deploying two mandatory
containers is not this target. Individual job failures are isolated. Reads
remain available while backups run, subject to explicit resource limits.

Both jobs use different **user-supplied** Restic passwords under
[product contract section 6.6.1](../BACKUP_SERVICE_CONTRACT.md#661-user-owned-restic-passwords).
Archive activation or migration does not authorize generating passwords,
changing existing ones or selecting replacements for the user. Missing user
input or off-host custody confirmation blocks new repository initialization.

Every archive-enabled deployment has its own qualified offsite root. Beneath it the exact logical paths
are `Production Data` and `Revision Archive`, each a separate Restic repository.
The target shape is `<qualified-v2-root>/Production Data` and
`<qualified-v2-root>/Revision Archive`. Profilectric's current
`isyreport-backup` is itself a v1 Restic repository root: do not nest new
repositories inside it while retaining the old repository. Select/qualify a
separate deployment-owned v2 root during migration preparation; its location
is an explicit activation input, not an automatic folder move. Other providers retain these
logical names through their path adapter. Credentials may share one dedicated
provider account, but repository passwords and write/maintenance authorities
are separate. Provider access alone cannot decrypt either repository.

The local archive is ordinary directly readable content in a dedicated volume
or qualified object-store namespace, not an encrypted Restic repository. The
first adapter uses a dedicated local filesystem volume; another adapter may use
MinIO after satisfying the same package/read/verification contract. No archive
payload, history catalog, package staging or recovery directory may overlap a
production source or its backup staging. Host disk encryption and protected
transport remain independent deployment choices; readable does not mean public.

## 3. Data ownership and the production boundary

This section governs archive-enabled consumers only; it does not change the
data layout or backup scope of IsyDocs or another backup-only deployment.

The local archive owns permanent content, history manifests, tenant ownership,
searchable document/revision bindings supplied by the application, dependency
closures and verification receipts. It must be independently understandable
after losing the production database. Indexes are rebuildable from committed
manifests; an index file alone is not preservation authority.

Production owns current work and minimal immutable archive references. Such
references are allowed in Production Data; archived bodies, historical input
snapshots, historical revision/evidence tables and duplicate archive catalogs
are not. Current business content may naturally equal an approved revision;
this rule prohibits a second historical corpus, not current work. The split
must be physical/logical at the source, not a guessed SQL-table exclusion on
an otherwise unrestorable database dump. A dedicated archive volume plus the
application's production/archived-metadata schema migration establishes it.

Production backup records the exact archive roots its references require.
Archive backup records a complete verified committed-generation watermark.
Schedules may differ: a newer complete archive backup may satisfy an older
production backup. Recovery proves all referenced roots are present; it never
assumes two independently successful timestamps imply a usable pair.

## 4. Features and their small acceptance checks

Each F ID is one deliverable with one named focused detector. Start with a
normal small fixture; add only the directly named safety check. Each detector
must produce a result and identify the failing feature. No feature below is
currently a new PASS merely because an older primitive exists.

### F01 — Optional activation, independent jobs and offsite paths

Add a strict versioned `isy.backup.config/v2` with optional, default-off
`archive.enabled`. Backup-only configuration needs only its normal backup job;
archive-enabled configuration requires both `production-data` and
`revision-archive`, with own source sets, repositories, schedules, restore policy,
credentials, staging, locks and receipts. Multi-job mutating commands require
an explicit job selector; single-job backup-only operation may retain its
documented single-job command, and v1 commands are unchanged. Initial execution
may serialize expensive
jobs to bound load, while maintaining separate deadlines and results. Archive
lookup/saving has no dependency on SaaS or either offsite job being available.

Small test `ARCH-01`: run two tiny source sets through both jobs and restore
each; assert the exact job/path/source identity and absence of the other set.
The same fixture rejects overlapping repositories or source/staging roots.
Include a backup-only baseline: unchanged v1 configuration and v2 configuration
with archive omitted/false run normal backup/restore without archive credentials,
mounts, routes, jobs or alerts. The archive-enabled example alone enables the
extra capability and requires its complete configured protection.

### F02 — Readable persistent local archive

Provide a private archive adapter with durable package/manifests and a
rebuildable index. Local writes are verified, persistent across container
replacement, tenant-scoped and independent of encrypted backup storage.

Small test `ARCH-02`: save a tiny package, restart the service against the same
volume and read identical bytes without a Restic password or provider access.

### F03 — Safe immutable save

History's HP01/HP02 local implementation (2026-11-24) adds a per-tenant
`index.sqlite` containing package/root/order keys and committed blob ownership.
It is disposable and rebuilt from verified immutable manifests when absent or
the manifest directory changes. Package pages use indexed keysets ordered by
generation and binary package ID; ordinary paging/blob ownership reads do not
enumerate the manifest directory. Exact package reads still verify the selected
manifest and requested bytes. Full capture deliberately enumerates all selected
packages through its existing owner. The pinned Node 22.18 runtime supplies
SQLite; there is no new npm dependency.

New producers explicitly open/renew a tenant/client-bound upload with
`POST /v1/tenants/:tenant/uploads/:uploadId` (empty body, no query). The response
is `isy.archive.upload/v1` with `upload_id` and `expires_at`. Its lease lasts
15 minutes; the same active owner renews it. PUT blob and POST package requests
carry `X-Archive-Upload-Id`. Missing/expired/foreign ownership refuses a new
leased commit; an exact committed retry retains its original receipt after
expiry. Committed shared blobs can be reused by the selected upload.

`uploads.sqlite` owns temporary leases and blob witnesses independently of the
rebuildable index. Ownership is durable before leased bytes are published.
Publication and collection share the tenant's SQLite fence. The existing service
loop visits one configured tenant per minute, collecting at most 100 expired
upload/blob candidates and their owned crash-staging directories. Every live
upload and committed blob protects its content. Successful commit removes
redundant temporary blob witnesses; expiry removes lease metadata. There is no
deletion API for committed history.

Predecessor uploads without this header remain explicitly unclassified and are
held, including their old incoming files. Unknown bytes are never inferred
disposable from age or from index absence. Existing producers therefore remain
safe while new producers adopt leases explicitly; this does not claim all old
orphans have been reclaimed. `storageUsage` is an explicit physical inventory
separating committed, uncommitted and staging bytes; the existing summary's
`bytes` remains committed unique content. Source repair/adoption, offsite
rotation and recovery quarantine retain their existing owners.

Stage a generic application package, validate every required byte/hash/size,
then atomically publish a durable commit manifest. Only committed complete
packages are listed/read/backed up. Exact retries return the original receipt;
the same identity with changed content is rejected. Committed history has no
overwrite/delete operation. Deduplication is scoped within the declared
application/tenant boundary, with no cross-tenant existence disclosure.

Small test `ARCH-03`: commit one package twice, obtaining one identity and one
stored copy; a missing required blob or changed retry cannot become committed.

### F04 — Tenant-bound listing and reading

Applications authenticate and authorize their users, then call a separate
private application interface. A trusted application identity binds allowed
deployment and tenant scope; caller-supplied tenant IDs alone are insufficient.
Requests use logical package/document identifiers, never provider paths or
credentials. List/read resolve committed manifests and verify returned bytes.
The existing installation-agent command socket does not become a public
document API or receive arbitrary file access. Reads are automatically audited.

Small test `ARCH-04`: two tenants store packages with identical document labels;
each can list/read only its own content, including a rejected direct ID request
for the other tenant. A locally altered blob yields an integrity error.

### F05 — A stable archive capture boundary

Pin one complete committed manifest root/watermark and enumerate all reachable
content. New commits can continue; a later commit belongs to a later backup.
Staged files never appear in the capture. Existing committed bytes cannot be
removed underneath capture. The receipt records the exact root and coverage.

Small test `ARCH-05`: pin generation 1, append generation 2 during capture and
restore the pinned set; generation 1 is complete, with no partial generation 2.

### F06 — Production Data backup

Back up only production sources, using the existing required-source and
encrypted target machinery. Preserve application-qualified consistency across
current database/files, controlled entry/exit and write-resumption proof.
The container/application adapter owns this; Jenkins is not the scheduler or
write-pause owner. Network upload runs after capture releases a write pause.

Small test `ARCH-06`: capture one ordinary business row and referenced current
file through the qualified application boundary, then really restore them in
isolation. A unique archive marker must be absent from the restored database,
objects and manifest; the capture pause must be released even on capture failure.

### F07 — Revision Archive backup

Back up the complete committed local archive, all permanent history/tenant
metadata, interpretation material and receipts to the mandatory encrypted
`Revision Archive` repository. Reuse Restic/rclone; no second crypto or cloud
engine. Backups transfer missing chunks rather than a new full copy each time.
Offsite unavailability leaves local saves readable and explicitly
`OFFSITE_PENDING`; it cannot produce a protected PASS. A required configured
maximum unprotected age drives the external alert, rather than an invented SLA.

Small test `ARCH-07`: create two archive generations, take two encrypted
snapshots and restore the latest without the production database. Both old and
new revisions and ownership metadata resolve; the production marker is absent
and a wrong repository password cannot read the snapshot. Record chunk reuse.

### F08 — Independent isolated restore and reconstruction

Support selecting a job and exact snapshot into a new quarantine location.
Validate trusted catalogs, every selected closure and restored indexes. A
combined full-loss recovery additionally checks the production root references
against the restored archive. Never restore over live data to satisfy a lookup.
The archive can rebuild its search index from manifests without production.

Small test `ARCH-08`: restore production and a covering archive snapshot into
empty locations; resolve all production references. Delete only the disposable
archive index, rebuild it and retrieve a known older package. A missing required
archive root prevents a complete-recovery verdict.

### F09 — Tenant-specific recovery for the application

Offer a bounded, tenant-bound recovery request/status/result interface. Restore
only an authorized closure when supported; if the backend requires a larger
snapshot restore, keep that entire working area private. Expose only verified
requested results, expire them and record cleanup. Application UI owns the
friendly document history and progress messages. No provider credentials or
other tenants' recovered files reach a browser. Repairing the primary archive
is a separately authorized operation, not a side effect of requesting a file.

Small test `ARCH-09`: make one local package unavailable in a disposable store,
request it for tenant A from a known offsite snapshot and retrieve verified
bytes through the application adapter. Tenant B cannot see the request/result;
expiry removes only disposable recovery bytes, preserving both archives.

Current mechanism: optional `archive.recovery` config selects the private bounded
request queue, offsite target and TTL. Existing application read/list paths reuse
verified client/tenant-bound quarantine. Recovery marks primary repair required;
the existing minimal coverage witness prevents incomplete primary capture from
claiming full preservation. SaaS receives safe aggregate counts/errors/times.
See the implementation contract and current checklist for observed qualification.

### F10 — Separate rotation and permanent preservation

Each job has its own explicit retention policy and maintenance operation.
Archive retention rotates recovery points, never committed local history.
Every newer archive snapshot includes the full permanent corpus. Catalog
coverage checks reject loss of previously committed required generations.
Pruning must retain a complete independently restore-validated covering archive
point and the roots required by retained production recovery points; retained
legal/incident holds also apply. Repository selection is mandatory. Restore
keys/recovery material live outside the failed host and have tested escrow.

Small test `ARCH-10`: retain an old revision, add a new one, restore-validate
the new snapshot and rotate the old snapshot; both revisions remain readable
locally and in the retained offsite snapshot. Production repository identities
and snapshots are unchanged by archive retention.

The private application API also exposes read-only exact-package protection at
`POST /v1/tenants/:tenant/protection`. A closed
`isy.archive.protection-request/v1` supplies a required configured archive
`target_id` and 1..2048 unique `packages: [{package_id, root}]`. Existing client/
tenant authorization and audit apply. The retention owner's covering snapshot
selection supplies current-config independent restore evidence and verifies the
requested roots against the actual encrypted pin. The configured permanent
local store separately verifies each exact package and all its bytes; temporary
recovery quarantine cannot satisfy that check.

Verification is scoped to the exact snapshot. A newer failed verification of
that point invalidates its older successful proof until verification succeeds
again; another independently verified covering point can still qualify.

`isy.archive.protection/v1` binds tenant/target, target type, configuration hash,
full immutable snapshot ID, archive pin root, restore operation/time and
`packages_sha256`, the canonical SHA-256 of descriptors sorted by package ID.
Missing local data, uncovered roots or absent matching restore evidence fail
explicitly. A filesystem target can report coverage but cannot qualify Core's
offsite requirement. The adopter must qualify the selected independent offsite
target before admitting application retirement. The query neither deletes data
nor changes backup/retention policy, and exposes no provider paths or credentials.

### F11 — Per-feature status and external monitoring

Report local archive integrity/availability, each job's last attempt/success,
archive protected watermark/backlog, restore-test age, retention result and
job-specific failure. A production PASS must never conceal archive failure.
For a backup-only configuration, archive is not enabled and contributes no
health requirement or failure; do not report an unused feature as broken.
Extend the existing versioned receipt, installation-agent observation and
external-monitor contracts; sanitized summaries contain no document content or
storage credentials. The external parent still detects a silent failed host.

Small test `ARCH-11`: run a passing production job and a failing archive target;
observe production PASS, archive FAIL and the archive-specific external alert,
then one recovery transition after a successful archive retry.
With archive disabled, the normal backup baseline remains healthy without any
archive observations, credentials or missing-archive alert.

### F12 — Explicit migration and recovery continuity

Inventory the v1 combined repository, current revision registry and all required
content. File-backed, resumable migration copies and verifies the complete
archive, establishes tenant/code/revision lookup and records old/new roots.
Quiesce relevant changes for the final delta and explicit reader/writer cutover;
no hidden dual-write/fallback. Only then enable separate production capture.
Retain old repositories/data as read-only recovery evidence until a later
separately authorized retirement. Never reshape or move live Restic internal
files or simply point the old repository at a new path.

Small test `ARCH-12`: migrate one existing document with revisions 00/01 and a
current production record, interrupt/resume once, then use the new read path
and independently restore both new jobs. Verify unchanged identities/hashes
and an intact old repository. Missing archive coverage blocks cutover.

## 5. Implementation phases

The [implementation plan](ARCHIVE_AND_SEPARATE_BACKUPS_IMPLEMENTATION_PLAN.md)
expands these six phases into sixteen small slices, S01a–S06b, with dependencies,
affected source sectors, focused checks and done conditions. It owns the current
execution cursor and per-slice findings; this contract owns requirements.

All slices start `PLANNED / NOT RUN`. Existing passing backup primitives are
reused, but are not end-to-end evidence for this extension. Implement only the
next coherent slice, run its named detector and update the plan's memory before moving
on. Safety failures block dependent features; an unrelated job can still run.

1. **S01 — Job configuration and execution boundary (F01).** Extend schema,
   config loading, per-job identity/locks/paths, CLI and local control selection.
   Update the installation-agent protocol and evidence summaries coherently.
   Own test: ARCH-01. No archive service or tenant UI work yet.
2. **S02 — Persistent archive save/read (F02–F04).** Implement the local adapter,
   atomic package commit, private tenant-bound interface and byte verification.
   Freeze the generic package/API schemas and Core release/receipt protocol
   before consumer implementation. Own tests: ARCH-02, ARCH-03, ARCH-04.
3. **S03 — Complete capture and independent backup jobs (F05–F07).** Add pinned
   archive capture and the product-qualified production consistency adapter;
   connect two separate repositories. Own tests: ARCH-05, ARCH-06, ARCH-07.
4. **S04 — Recovery and rotation (F08, F10).** Add index reconstruction,
   covering-root recovery checks and job-specific preservation guards. Own
   tests: ARCH-08 and ARCH-10. Reuse existing escrow/restore machinery.
5. **S05 — Application retrieval and monitoring (F09, F11).** Integrate tenant
   authorization, visible history/recovery status and existing external
   monitoring with per-job observations. Own tests: ARCH-09 and ARCH-11.
6. **S06 — Migration and final smoke (F12).** Rehearse a tiny current-layout
   fixture and execute ARCH-12 and the journey below. Actual deployment,
   credential provisioning and customer cutover remain separately authorized.

This sequence extends existing `src/config`, `src/domain`, `src/operations`,
`src/adapters`, `src/runtime`, `src/evidence` and `schemas` ownership. Add one
archive adapter/interface sector, not parallel schedulers or backup engines.
Production backup adapters stay generic; revision rendering and numbering stay
in their applications. No new dependency is assumed by this plan.

## 6. Small-test execution and final smoke

Join existing unit/contract/integration sectors and the application's managed
test inventory; do not add one runner or registry identity per feature. At
implementation time record each exact selector after its owning test exists.
No runnable command or passed test is invented in this planning contract.
Use direct real filesystem/Restic fixtures where needed; fake provider commands
alone cannot prove encryption, reconstruction or restore. Existing qualified
target adapters can serve focused development checks. A disposable pCloud
backup/readback/restore is needed once for the selected target configuration
before activation, not after each slice or against customer repositories.

Final `ARCH-SMOKE`: two synthetic tenants; one document at 00 then 01; one
ordinary business record. Save/read archive content, run both jobs into the two
separate repositories, restore into empty storage without the original archive
or production database, rebuild history and retrieve 00 for the correct tenant.
Prove production contains no archive marker and archive contains no production
marker. Rotate an obsolete recovery point and retrieve 00 again. Exercise one
failed archive target while production status remains truthful; verify failure
and recovery visibility. Clean up only smoke-owned temporary resources.

## 7. Evidence memory and completion

The initial phase snapshot below remains planning provenance. Current
per-slice status/results belong in the [current implementation checklist, section 5](ARCHIVE_AND_SEPARATE_BACKUPS_IMPLEMENTATION_PLAN.md#5-execution-cursor-and-findings-memory),
not a second execution diary here. The completion/evidence rules below remain
binding for that memory.

- S01 / ARCH-01: PLANNED, no new implementation or test result.
- S02 / ARCH-02..04: PLANNED, no new implementation or test result.
- S03 / ARCH-05..07: PLANNED, no new implementation or test result.
- S04 / ARCH-08, ARCH-10: PLANNED, no new implementation or test result.
- S05 / ARCH-09, ARCH-11: PLANNED, no new implementation or test result.
- S06 / ARCH-12, ARCH-SMOKE: PLANNED, no migration or smoke executed.

For each completed feature record: changed files, exact input/source identity,
exact command, observed exit/native verdict, retained evidence path, cleanup,
and the remaining functional limitation. Use PASS, FAIL, BLOCKED or NOT RUN;
never convert a missing check to a passing implementation claim. Planning
documents are not evidence of current live protection. Completion needs the
named small tests and final composed smoke; release/live qualification retains
its owning contract and user-authorized scope.

### Planning handoff — 2026-11-10

Created this reusable extension and the Core adoption contract; linked the
existing service product/implementation/testing contracts and READMEs to them.
Core records the accepted successor as REV-054, preserving existing decision
IDs and dated v1 conformance. Its storage route now discovers both authorities.
No runtime source, test runner, config schema, live repository, data, credentials,
schedule or deployment was changed. Operational source/key selection, job
cadences, maximum unprotected age and capacity must be explicit deployment
inputs before activation; the application/API schemas are frozen in S02 before
consumer implementation. None of those settings is guessed from v1 defaults.

Task class: `behavior_change` limited to documentation navigation and its
focused existing route regression; product changes remain PLANNED. Validation
hypothesis: the new authority must be discoverable, all feature detectors and
slices must exist, links must resolve, and no implementation PASS may be implied.

Checks run from `isyreport-core`, all exit 0:

```bash
node tools/agent/check-navigation.mjs
node --test --test-name-pattern='separate archive backup extension' tools/agent/brief.test.mjs
git diff --check -- docs/DOCUMENT_REVISION_SYSTEM_LIVING_IMPLEMENTATION_CONTRACT.md docs/revision-system/STORAGE_ARCHIVE_BACKUP_AND_RECOVERY.md docs/revision-system/ARCHIVE_BACKUP_EXTENSION_CONTRACT.md docs/revision-system/README.md docs/revision-system/ACTIVE_WORK.md docs/revision-system/IMPLEMENTATION_CONFORMANCE.md docs/README.md docs/NAVIGATION.md docs/navigation/agent-routes.json tools/agent/brief.test.mjs
```

The route regression passed 1/1. From `isy-backup-service`,
`git diff --check -- README.md BACKUP_SERVICE_CONTRACT.md IMPLEMENTATION_CONTRACT.md TESTING_CONTRACT.md docs/ARCHIVE_AND_SEPARATE_BACKUPS_CONTRACT.md`
also exited 0. A local Python structure/link inspection exited 0: all 15 local
links across the two new contracts resolve, F01–F12 each have one named
ARCH-01..12 detector, S01–S06 exist and ARCH-SMOKE is defined. Those are planning
checks only. No runtime feature test, container build, provider operation or
standard gate was warranted for this contract/navigation task.

### S01b command capability implementation clarification (2026-11-10)

The v2 coordinator advertises read capability plus the capabilities corresponding
to `control.allowed_commands` only when control is enabled. Admission and
observation use that same derived set; disabled commands are not offered by SaaS.
Independent job scheduling does not imply permission to run operator commands.
Restore-test commands pass their command ID, expected target/latest snapshot and
cancellation signal to the existing restore verifier, just as v1 does. The
selected snapshot cannot silently become a different restore request.
Job identity is required on v2 local commands and included in local results;
the consuming installation agent checks it before reporting success.

The v2 executor uses the existing bounded provider termination while it owns a
serialized command, reports CANCELLED accurately and persists job-owned terminal
proof/cursors using EvidenceStore. Check commands emit repository/data verification
receipts; failed/cancelled execution emits safe terminal evidence as well.
These receipts follow the existing job cursor/outbox/SaaS ingestion path.
