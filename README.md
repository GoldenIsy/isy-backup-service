# Isy Backup Service

Reusable, provider-neutral backup service for IsyReport, IsyDocs, and future
Isy services.

The authorities are:

- [`BACKUP_SERVICE_CONTRACT.md`](BACKUP_SERVICE_CONTRACT.md): product vision,
  features, safety boundaries, and acceptance criteria;
- [`IMPLEMENTATION_CONTRACT.md`](IMPLEMENTATION_CONTRACT.md): concrete runtime
  architecture, interfaces, schemas, workflows, and rollout;
- [`TESTING_CONTRACT.md`](TESTING_CONTRACT.md): risk-based test inventory,
  evidence rules, failure injection, and qualification gates;
- [`docs/SAAS_CONTROL_PLANE_INTEGRATION.md`](docs/SAAS_CONTROL_PLANE_INTEGRATION.md):
  credential-free local installation-agent interface, observations, command
  admission, offline behavior, security boundary, required changes, and tests.
- [`docs/ARCHIVE_AND_SEPARATE_BACKUPS_CONTRACT.md`](docs/ARCHIVE_AND_SEPARATE_BACKUPS_CONTRACT.md):
  optional extension being implemented, OFF by default and activated by
  configuration, for a readable permanent local archive and
  independently scheduled Production Data / Revision Archive encrypted offsite
  jobs; twelve small feature checks and final smoke.
- [`docs/ARCHIVE_AND_SEPARATE_BACKUPS_IMPLEMENTATION_PLAN.md`](docs/ARCHIVE_AND_SEPARATE_BACKUPS_IMPLEMENTATION_PLAN.md):
  six phases, sixteen implementation slices, dependencies, focused checks,
  migration rehearsal, final smoke and the current execution cursor.

The planned archive capability does not change normal backup operation for
IsyDocs or other consumers that do not enable it. No archive volume, credentials,
API, backup job or monitoring obligation is required in backup-only mode.

## Current status

The repository now contains a tested long-running runtime and one-shot command
surface. It can
validate configuration, diagnose dependencies, capture filesystem,
PostgreSQL, and MinIO/S3 data, create and check Restic snapshots, list
snapshots, apply explicit policy-driven retention with a separate receipt, and
restore a snapshot into an isolated directory. `serve` schedules
recurring backups, publishes an independent heartbeat, exposes private
liveness/readiness/status endpoints, recovers interrupted journal state, and
handles orderly container shutdown.

Every completed backup also publishes an immutable, allowlisted operation
summary under the private state directory. The local evidence store provides
stable bounded cursors, restart-safe runtime/observation sequencing, atomic
current observations, and retention guards for the latest required success,
latest restore-test proof, and unresolved failure. When `control.enabled` is
true, an owner/group-restricted Unix socket exposes only bounded status,
observation, receipt-history, and operation-detail GET routes. It never copies artifact
paths, repository locations, provider output, finding details, or credentials
into control-plane evidence. Explicitly allowlisted backup, repository-check,
read-data-check, isolated restore-test, and bounded cancellation commands use the same socket and are
durably admitted before execution.

The runtime carries PostgreSQL 16 client tools. PostgreSQL sources must use
major version 16 so capture never relies on an older `pg_dump` than the server.
Large Restic runs resolve snapshot identity from the repository's unique
backup-set tag instead of relying only on bounded progress output. Automated
PostgreSQL restore tests remain non-superuser: they validate the complete
archive table of contents and restore ordinary schema/data/constraints while
leaving event-trigger creation to the documented administrator-led disaster
restore.

PostgreSQL sources can select exact `exclude_table_data` names and explicitly
qualify `row_security_tables` before capture. The configuration digest and
capture manifest record the selection. Native adopters qualify actual dump,
restore, expiry and source admission; these options enable no target by default.
The archive extension also provides the guarded tenant-purge recovery protocol,
retention holds and backup-only private transport described in the archive
contract. Its actual Core composition is documented in `TESTING_CONTRACT.md`.

The IsyDocs development deployment was the first qualified pilot. IsyDocs
production activated the digest-pinned service on 2026-11-01 after dual-target
backup, repeated isolated pCloud restore, guarded snapshot deletion, and live
L4 proof. Its former Jenkins scheduler is disabled and retained only as
rollback evidence. Other services still require their own admission and
retirement decisions.

The optional v2 extension has strict separate-job configuration, local
scheduling/control, immutable tenant-scoped archive save/list/read, and sanitized
Core-to-SaaS status/receipt reporting and signed job-specific operator commands
in local source with focused checks. Job-owned check/cancellation proof and
durable SaaS verification/restore visibility are included.
Focused local checks now also cover Core's real archive adapter, independent
encrypted backups and a cold archive restore followed by a fresh Core read.
V2 jobs can explicitly configure the private application pause boundary under
`consistency` with `strategy: quiesced`, `socket`, `token_file` and
`max_pause_seconds`. Archive-enabled Core sets `archive_references: true` to record
its required tenant-owned package roots in the captured manifest. It pauses only
capture and confirms resumed writes before upload, including after source failure. The application must implement the
qualified lease-bound interface in implementation-contract§7.5. A focused
devbranch fixture proves real Core pause and PostgreSQL/MinIO capture/restore.
Matching artifact recovery/rotation, tenant-specific offsite retrieval and
existing-history replacement preparation now have focused proof. The composed
normal devbranch smoke passes, including actual current DB/files, matching cold
recovery, isolated old-document rendering and actual Core-to-SaaS observations. The
[slice plan](docs/ARCHIVE_AND_SEPARATE_BACKUPS_IMPLEMENTATION_PLAN.md) records
exact results and the next slice; no v2 customer activation is claimed.

The intended delivery is one versioned OCI image deployed as a separate
instance in each application stack. Every instance has its own configuration,
credentials, repositories, cache, receipts, and monitoring identity.
The image also exports its complete Compose/config/credential-helper bundle, so
an on-premise host does not need source-repository access.

Planned instances include:

- central IsyDocs;
- IsyReport development;
- each Profilectric/on-premise installation;
- other Isy services added through source and destination adapters.

Plex and its existing pCloud mount remain outside this service.

## Intended image

```text
ghcr.io/goldenisy/isy-backup-agent:<version>
ghcr.io/goldenisy/isy-backup-agent@sha256:<digest>
```

Production deployments must use an approved digest. Runtime credentials must
never be included in the image, repository, Compose source, Jenkins parameters,
or logs.

## Repository layout

```text
isy-backup-service/
├── README.md
├── BACKUP_SERVICE_CONTRACT.md
├── IMPLEMENTATION_CONTRACT.md
├── TESTING_CONTRACT.md
├── package.json
├── config/                       # strict schema and provider examples
├── schemas/                      # runtime receipt schemas
├── src/                          # coordinator, adapters, security, and CLI
└── tests/                        # unit, contract, and local integration tests
```

Generated JavaScript is written to `dist/` and is not versioned.

The container defaults to the long-running service. Build and inspect it locally
without starting the service with:

```bash
docker build -t isy-backup-agent:local .
docker run --rm --read-only --cap-drop ALL \
  --security-opt no-new-privileges isy-backup-agent:local version
```

[`compose.example.yml`](compose.example.yml) shows the long-running security,
health, configuration, and mount boundary.

Remote and on-premise installation is documented in
[`docs/ON_PREMISE_DEPLOYMENT.md`](docs/ON_PREMISE_DEPLOYMENT.md). The public
GHCR image can be pulled anonymously; publishing uses GitHub Actions'
repository-scoped token and does not require a personal Git password or token.

## Implemented commands

```text
isy-backup version
isy-backup deployment export --output /empty/deployment/directory
isy-backup serve --config /absolute/config.yml
isy-backup config validate --config /absolute/config.yml
isy-backup doctor --config /absolute/config.yml
isy-backup repository init --config /absolute/config.yml --target <id>
isy-backup backup --config /absolute/config.yml
isy-backup check --config /absolute/config.yml --target <id>
isy-backup snapshots --config /absolute/config.yml --target <id>
isy-backup restore --config /absolute/config.yml --target <id> \
  --snapshot <id> --output /new/isolated/path
isy-backup restore-test --config /absolute/config.yml
isy-backup forget --config /absolute/config.yml --target <id> \
  --snapshot <id> --confirm-delete <same-id>
isy-backup retention --config /absolute/config.yml --target <id>
isy-backup status --config /absolute/config.yml
isy-backup status --healthcheck --config /absolute/config.yml
```

## Read-only installation-agent socket

The optional local interface is disabled unless this strict configuration is
present with `enabled: true`:

```yaml
control:
  enabled: true
  socket: /run/isy-backup/control.sock
  owner_uid: 1000
  group_gid: 1001
  mode: "0660"
  installation_id_file: /run/isy-backup/installation-id
  allowed_commands: [backup, repository-check, read-data-check, restore-test, cancel]
  max_receipt_page_size: 100
```

The socket supports `GET /v1/status`,
`GET /v1/observations/current`, bounded `GET /v1/receipts`, and
`GET /v1/operations/{operation_id}`, plus the four allowlisted command POST
routes. The installation ID may be fixed or read from the shared public
identity file written after agent enrollment. Unknown routes fail closed.
[`compose.example.yml`](compose.example.yml) initializes and
shares only `/run/isy-backup`; it does not share the Docker socket or publish a
port. The installation-agent container joins supplemental group `1001` and
mounts the same named volume.

Repository initialization is deliberately separate from scheduled/manual
backup. Restore refuses output paths that overlap sources, state, staging, or
filesystem repositories. Snapshot deletion requires the same immutable ID
twice and runs Restic `forget --prune`; provider files must never be deleted
manually because doing so can corrupt the repository.

## pCloud configuration

Restic reaches pCloud through rclone. Start with
[`config/providers/pcloud-eu.example.yml`](config/providers/pcloud-eu.example.yml).
The dedicated account's rclone configuration and the independent Restic
repository password are mounted as owner-only files. `RCLONE_CONFIG` receives
the config path, never the OAuth token as a command argument.

The IsyDocs development flow was first qualified on 2026-10-31 with a
disposable pCloud repository. On 2026-11-01 it was cut over to the dedicated
EU account and the company-owned shared folder visible to that account as
`IsyDocs-backup`. The live qualification proved EU-only OAuth identity,
shared-folder write/read/delete access, initialization, encrypted dual-target
backup, Restic check, isolated restore, PostgreSQL archive parsing, and guarded
`forget --prune`. The retained development repository is below
`IsyDocs-backup/testing/dev-isydocs/restic`.

Restic snapshots must be removed with the guarded `forget` command, never by
deleting repository files in pCloud. rclone file deletion works with OAuth and
pCloud moves deleted provider objects through its Trash lifecycle. Emptying
Trash through rclone is a separate pCloud API limitation that requires storing
the account username/password; this deployment intentionally does not do so.

## Validation

Targets may set `verification: read-data` to run `restic check --read-data`
after every snapshot. This is stronger and more expensive than the default
metadata check; use it when a run must prove remote pack readability.

Run `npm run test:mutation` for the focused mutation gate over result
aggregation, restore guards, mutation locking, and secret redaction. The
initial enforced floor is 60%; raise it only after killing meaningful
survivors rather than excluding difficult production branches.

Install exact locked dependencies and run the checks with:

```bash
npm ci --ignore-scripts
npm test
```

The suite compiles strict TypeScript and runs repository, unit, CLI, and local
integration tests with synthetic data and fake external binaries. No live
credentials or customer data are required.

The optional cross-repository recovery check uses the real Core archive client
and verified legacy-history transfer adapter for revision sources, regeneration receipts, access history
and a complete WorkOrder closure over signed00/01 history,
the service daemon and two local encrypted Restic
repositories. Supply an existing Core backend test image and a Restic executable
(or `ISY_CAPTURE_TOOL_IMAGE` selecting an existing tool image);
it does not build an image or access live services:

```bash
ARCHIVE_TEST_RESTIC=/absolute/path/to/restic \
ISY_CORE_CONSUMER_IMAGE=<existing-core-backend-test-image> \
ISY_CORE_SOURCE_ROOT=/absolute/path/to/isyreport-core \
node --test tests/integration/archiveCoreConsumer.test.mjs
```

Run `npm run build` first to compile the current TypeScript service. Without the
two opt-in tool/image variables, the check is explicitly skipped. Its synthetic
Production Data fixture contains current files and minimal revision references;
this check does not qualify a full Core database capture, renderer or SaaS ingest.
The [testing contract](TESTING_CONTRACT.md#23-local-integration) describes the boundary.

The focused paired-source check additionally requires a cached tool image with
pg_dump, pg_restore, rclone and Restic, and the existing devbranch network. It
creates only disposable test-owned PostgreSQL/MinIO/Core containers, with no
published ports or production access. The tool/helper containers use the invoking
user's ID so the private socket and captured files stay accessible.

```bash
ISY_CAPTURE_TOOL_IMAGE=isy-backup-agent:isydocs-dev-current \
ISY_CORE_CONSUMER_IMAGE=<existing-core-backend-test-image> \
ISY_CORE_SOURCE_ROOT=/absolute/path/to/isyreport-core \
node --test --test-name-pattern='ARCH-06 real Core pause' tests/integration/archiveCoreConsumer.test.mjs
```

It queues writes while paused, captures actual SQL and objects, releases writes
before upload, then restores the encrypted snapshot into another database and
bucket and checks the row/file hash. This small current-data fixture qualifies
capture consistency, not full Core schema recovery or matching archive recovery.

### Matching archive recovery and rotation

For archive-enabled production jobs, capture must record the application's
required archive roots (`consistency.archive_references: true`). Restore an exact
production point together with a covering archive point:

```bash
isy-backup restore-pair --config /absolute/jobs.yml --target offsite --snapshot <production-snapshot-id> --archive-target offsite --output /private/new-recovery-directory
```

Add `--archive-snapshot <id>` to require a particular archive point. Otherwise
the command selects the newest covering point from encrypted repository metadata.
It verifies the restored source bytes and every archived package/blob in private
quarantine. The database dump is an artifact for the existing application restore
procedure; this command does not import it over an application database.
It works without the primary archive or a local recovery catalog. A mismatching
archive point cannot produce a complete-recovery PASS.

Archive `retention --job revision-archive` and `forget --job revision-archive`
retain a complete covering archive point with successful matching-config restore
proof. An independently successful `restore-test`, or a verified `restore-pair`,
provides that proof. Coverage includes retained production references and all
previously backed-up permanent packages. Explicit `isy-backup-hold` snapshot tags
also prevent deletion. Primary archive history is never pruned. Losing local
proof blocks rotation until a new restore verification succeeds.

`service.apply_retention: true` applies each job's own configured policy after a
successful scheduled backup and any due restore-test. Production rotation keeps
its existing policy. Archive rotation uses a preview and removes only unprotected
owned snapshot IDs. Failures produce retention receipts and job finding codes on
the existing SaaS observation path; a later successful retry clears that finding.
Backup-only v1/v2 consumers keep their previous behavior and need no archive proof.

## Related existing authorities

- IsyReport backup capture and pCloud broker:
  `../isyreport-core/ops/deployment/scripts/`
- IsyDocs pCloud provisioning and readback verification:
  `../isydocs/tools/backup/`
- Slack notification bridge and monitoring:
  `../caddy/services-private/dashboard/`

These are implementation inputs. They remain authoritative for their current
deployments until an explicit, tested migration activates this service.

## Vaultwarden deployment and local email gate

`../caddy/services-private/vaultwarden/` owns the Vaultwarden deployment,
provider secret preparation, Compose bundle, access gate, migration and rollback.
The `vaultwarden` source adapter uses the pinned Node SQLite online-backup API,
a three-attempt stable window (SQLite data-version plus before/copy/after asset
inventories), standalone SQLite integrity checking, nonempty user validation,
and referenced attachment/file-send size checks. Continuous database writes
are bounded by a 60-second snapshot deadline and fail rather than claiming a
consistent capture. Sources are read-only; captures never stop the application
or use the Docker socket. Isolated restore tests recheck inventory and SQLite
application invariants. Control-plane evidence classifies this adapter as a
filesystem source without changing that protocol's source enumeration.

`service.status_token_file` optionally protects all private status HTTP routes.
`service.apply_retention` opts into scheduled policy retention after a passing
backup and no outstanding runtime/restore findings. Both are opt-in and leave
existing deployments' defaults unchanged. Heartbeats also carry the configured
target's last matching-config restore-test timestamp and result.

`monitor/watchdog.py` is a reusable, separately deployed local monitor and
HTTP authorization endpoint. It compares identity, heartbeat, scheduler,
operation deadlines, scheduled-backup deadlines, per-target backup freshness
and restore-test proof. A deadline already observed cannot be postponed by an
agent restart without a completed attempt. Notification state survives monitor
restart; the first verdict after restart must be freshly evaluated.

For Vaultwarden the owner explicitly selected **local-only monitoring**: no
external checker, inbound listener, or new public access. Access is permitted
when protection is healthy, or when the current incident has been accepted by
SMTP and the recipient envelope route remains available. A different incident
needs a new email; failed submission/envelope checks or a stale/dead watchdog
fail closed. SMTP acceptance is not proof of inbox receipt. Recovery and
unchanged-incident reminders are deduplicated; healthy checks send no mail.
This local gate deliberately does not satisfy the independent-host outage
detection acceptance criterion: an entirely stopped host cannot report itself.
Other deployments retain their existing external monitoring contracts.

Run the local watchdog logic tests with:

```bash
python3 -m unittest discover -s monitor -v
```

The Vaultwarden deployment's `tests/test-container-backup.py` exercises the real
Caddy/watchdog images against synthetic HTTP/SMTP dependencies, without stopping
production Mailcow or modifying vault data.

### Optional tenant recovery and deployment bundle

`isy-backup deployment export --archive --output /empty/deployment/directory`
selects the v2 archive example and exports `compose.archive.yml`. The ordinary
export stays backup-only. Configure independent offsite repositories/passwords,
the application token/allowed tenants, current production sources and the shared
private socket volume. Start the merged configuration with
`docker compose -f compose.yml -f compose.archive.yml up -d` only after adopter
qualification. The override provides writable private archive, recovery, staging
and socket volumes; its init service sets UID1000 ownership. The application
mounts the socket volume, never the archive/recovery data. A Core deployment must
also mount/configure its private capture socket and select
`consistency.archive_references: true`; the generic example cannot choose an
application's database, file selection or capture adapter for it.

Optional `archive.recovery` selects a private `directory`, an archive `target_id`,
`ttl_seconds` (60..604800) and `max_requests` (1..128). Omit it to disable recovery.
The bearer/tenant-authorized application API accepts
`POST /v1/tenants/:tenant/recoveries` with schema
`isy.archive.recovery-request/v1` and exactly one `package_id`, `blob_sha256` or
`entity_id`. GET the returned request at `/recoveries/:request_id`; states are
QUEUED, RUNNING, READY, FAILED and EXPIRED. Verified results use the request's
`/packages/:package_id` and `/blobs/:sha256` paths. Ordinary read/list paths also
reuse READY content for the same client/tenant. No offsite secret or local path
is returned. Core's optional recovery client retries its ordinary read after READY.

Recovery reads an actual encrypted snapshot and restores/verifies only the
requested tenant into quarantine. It expires the temporary bytes, preserves both
archives and does not repair primary content. A missing primary sets a visible
repair warning. Existing minimal package fingerprints prevent an incomplete
primary from being backed up as a new complete archive. A verified complete
capture clears the repair flag. SaaS receives counts, safe errors and times only.


Existing-history adopters can prepare a separate current database with Core's
explicit [transition tool](https://github.com/GoldenIsy/isyreport-core/blob/master/docs/revision-system/ARCHIVE_BACKUP_EXTENSION_CONTRACT.md#40-populated-source-transition-into-a-separate-database).
It archives verified history, proves ownership before filtering a native dump,
seeds minimal references/current heads and restores into an empty replacement.
Original SQL/files remain intact; it does not change a running deployment.
`ARCH-12 populated source` in the existing cross-repository integration sector
executes that actual CLI with cached images on devbranch's network. It checks
lossless current data, code-based00/01 lookup, absence of history bodies and a
body-omission mutant. No provider account, production build or live activation.


Final normal smoke: select `ARCH-SMOKE current SQL` in
`tests/integration/archiveCoreConsumer.test.mjs` with the same cached Core/tool
image opt-ins shown above. It uses disposable DB/MinIO/helper containers on the
devbranch network and the existing devbranch isolated renderer. The SaaS native
case optionally consumes its actual mapped observations via
`ARCHIVE_SMOKE_OBSERVATIONS_FILE`. Exact commands, setup/results and proof limits
are in the shared implementation memory; generated00 PDF/DOCX and the composed
verdict are under `tmp/archive-slices/final-smoke/`. None of this activates an
archive in production or qualifies a new image/provider deployment.

## Profilectric archive interface successor

History provider interfaces add indexed archive pages and explicit leased uploads
with bounded abandoned-upload collection. Immutable manifests remain authoritative;
legacy unclassified uploads stay held. See the [save/index/ownership boundary](docs/ARCHIVE_AND_SEPARATE_BACKUPS_CONTRACT.md#f03--safe-immutable-save)
and [qualification record](docs/ARCHIVE_AND_SEPARATE_BACKUPS_IMPLEMENTATION_PLAN.md#profilectric-archive-interface-candidate-2026-11-28).

Applications query exact protected package coverage through the authenticated
`POST /v1/tenants/:tenant/protection` API, using the same restore-verified
covering-point selector as retention. Permanent local bytes and target type are
checked explicitly; recovery quarantine does not replace the permanent copy.
