# Isy Backup Service Implementation Contract

Status: proposed implementation authority

Contract version: 1

Last updated: 2026-10-31

Owner: GoldenIsy / IsyReport operations

Depends on: [`BACKUP_SERVICE_CONTRACT.md`](BACKUP_SERVICE_CONTRACT.md)

Testing authority: [`TESTING_CONTRACT.md`](TESTING_CONTRACT.md)

The accepted [archive and separate backup extension](docs/ARCHIVE_AND_SEPARATE_BACKUPS_CONTRACT.md)
owns the planned v2 multi-job coordinator, writable local archive boundary,
private application interface, source separation and S01–S06 implementation
phases. The [detailed plan](docs/ARCHIVE_AND_SEPARATE_BACKUPS_IMPLEMENTATION_PLAN.md)
owns the sixteen S01a–S06b slices and execution memory.
Archive is an optional capability, disabled unless configuration explicitly
enables it. Gate its writable volume, application routes, jobs, credentials and
monitoring as one capability; existing backup-only consumers need none of them.
It explicitly amends the corresponding v1 decisions below; v1 runtime
and migration admission remain unchanged until that extension is implemented.

## 1. Purpose and authority

This contract defines how the Isy Backup Service is implemented. The product
contract owns goals, required behavior, and safety boundaries. This document
owns component boundaries, runtime behavior, schemas, adapter interfaces,
workflows, testing, image publication, and rollout.

When the contracts differ, the stricter safety requirement applies until the
conflict is resolved in both documents. Implementation convenience must not
weaken restore proof, credential isolation, required-target failure semantics,
or externally detected absence.

The target SaaS-IsyReport integration and the concrete backup-runtime delta are
owned by [`docs/SAAS_CONTROL_PLANE_INTEGRATION.md`](docs/SAAS_CONTROL_PLANE_INTEGRATION.md).
That integration uses the local installation agent and does not authorize the
backup container to hold SaaS credentials or expose a public listener.

The first implementation is a standalone service. Existing IsyReport and
IsyDocs backup paths remain active authorities until a deployment completes the
migration gates in Section 17.

## 2. Fixed implementation decisions

1. One OCI image serves every deployment. Configuration, not a
   deployment-specific build, selects behavior.
2. Restic owns encrypted repositories, snapshots, deduplication, checks,
   retention, and restoration.
3. rclone supplies provider connectivity not supported natively by Restic,
   including pCloud.
4. Resticprofile may supply reviewed profile, scheduling, hook, and metrics
   behavior. The public `isy-backup` command and Isy schemas remain the stable
   interface.
5. The image contains pinned Restic, rclone, and Resticprofile binaries. It
   never consumes a moving `latest` tag at build or runtime.
6. The Isy coordinator is strict TypeScript compiled to ESM and runs on a
   pinned active-LTS Node.js runtime.
7. YAML is the operator configuration format. JSON Schema is the validation
   authority. Runtime receipts and protocol payloads are JSON.
8. Every target has its own Restic repository and password. Multi-target
   backup does not reuse one repository across providers.
9. The service has a long-running `serve` mode for stack deployment and
   one-shot commands for tests, manual operation, and external schedulers.
10. The container does not receive the Docker socket and does not manage peer
    containers.
11. The monitoring parent is external to the protected application stack. It,
    not the backup container, owns missing-heartbeat and Slack escalation.
12. Plex and the existing Plex pCloud mount are outside this implementation.

## 3. Runtime architecture

```text
                         external monitoring environment
                    +--------------------------------------+
                    | parent heartbeat/freshness monitor   |
                    | alert policy -> existing Slack bridge|
                    +------------------^-------------------+
                                       |
                              authenticated HTTPS
                                       |
+---------------- application stack ---+-------------------------------+
|                                                                      |
|  PostgreSQL ----+                                                     |
|                 |      +------------------------------------------+   |
|  MinIO/S3 ------+----> | isy-backup-agent                         |   |
|                 |      | coordinator -> source adapters           |   |
|  files ---------+      |             -> manifest/receipt writer    |   |
|                        |             -> Restic/Resticprofile       |   |
|                        |             -> rclone                     |   |
|                        +---------+----------------+---------------+   |
|                                  |                |                   |
+----------------------------------+----------------+-------------------+
                                   |                |
                          local/S3/SFTP       pCloud/WebDAV/etc.
```

### 3.1 Process model

`isy-backup serve` is PID 1. It must:

- validate configuration and secret references before becoming ready;
- recover or classify interrupted local operations;
- start the heartbeat loop;
- schedule backup, check, retention, and restore-test operations;
- serialize conflicting operations;
- forward termination signals to active child processes;
- stop accepting new work during graceful shutdown;
- write a final bounded status receipt when shutdown is orderly.

One-shot commands execute the same operation services without starting the
scheduler or heartbeat loop unless explicitly requested.

### 3.2 Container health

The Docker health check runs:

```text
isy-backup status --healthcheck
```

It passes only when configuration is loaded, the scheduler loop is responsive,
and local state is readable. It does not claim that a recent backup exists.
Backup freshness is exclusively a parent-monitor decision.

## 4. Repository structure

The implementation converges on this layout:

```text
isy-backup-service/
├── README.md
├── BACKUP_SERVICE_CONTRACT.md
├── IMPLEMENTATION_CONTRACT.md
├── AGENTS.md
├── Dockerfile
├── compose.example.yml
├── package.json
├── package-lock.json
├── tsconfig.json
├── config/
│   ├── backup-config.schema.json
│   ├── backup-config.example.yml
│   └── providers/
├── schemas/
│   ├── receipt.schema.json
│   ├── heartbeat.schema.json
│   ├── manifest.schema.json
│   └── status.schema.json
├── src/
│   ├── cli/
│   ├── config/
│   ├── domain/
│   ├── operations/
│   ├── adapters/
│   │   ├── sources/
│   │   ├── targets/
│   │   └── monitoring/
│   ├── runtime/
│   └── security/
├── tests/
│   ├── unit/
│   ├── contract/
│   ├── integration/
│   ├── qualification/
│   └── fixtures/
└── .github/workflows/
```

Generated artifacts, provider credentials, repository passwords, staging data,
real deployment receipts, and live rclone configuration are forbidden in the
source repository.

## 5. Configuration implementation

### 5.1 Admission

Configuration admission occurs before network access or mutation:

1. Read exactly one configuration file.
2. Parse YAML with duplicate-key rejection.
3. Validate against `config/backup-config.schema.json`, rejecting unknown
   fields.
4. Normalize paths without resolving through untrusted symlinks.
5. Validate deployment and target identifiers.
6. Validate every referenced secret file's type, ownership, mode, and maximum
   size without logging its content.
7. Compute a redacted configuration SHA-256 identity.
8. Build immutable in-memory domain objects.

Admission errors use `CONFIG_INVALID` or `SECRET_INVALID`, exit before any
backup operation, and identify only the field or secret reference—not its
value.

### 5.2 Identifiers

Deployment, source, and target IDs match:

```text
^[a-z0-9][a-z0-9._-]{0,63}$
```

IDs are stable protocol identifiers. Renaming a target creates a new target
identity and requires explicit repository migration or reinitialization.

### 5.3 Secrets

Configuration stores absolute secret-file paths. Secret values in YAML are
forbidden. Recognized secret kinds include:

- PostgreSQL credentials;
- MinIO/S3 credentials;
- Restic repository passwords;
- rclone configuration or provider tokens;
- SFTP private keys and known-hosts material;
- heartbeat client credentials;
- optional direct-notification fallback credentials.

## 6. Domain model and state machine

### 6.1 Backup set

A backup set is the aggregate root for one capture attempt. Its immutable
identity contains:

```text
schema + deployment + environment + started_at + random_nonce
```

The external ID is:

```text
<deployment>-<UTC basic timestamp>-<first 8 hex of identity SHA-256>
```

### 6.2 Operation states

```text
CREATED
  -> PREFLIGHT_RUNNING
  -> PREFLIGHT_PASSED
  -> CAPTURE_RUNNING
  -> CAPTURE_VALIDATED
  -> TARGETS_RUNNING
  -> TARGETS_RECORDED
  -> FINAL_VALIDATION
  -> PASS | WARN | FAIL
```

Any running state may become `INTERRUPTED` after process loss. Any state may
become `FAIL` through a structured finding. State transitions are append-only
in the operation journal and atomically persisted.

`PASS` requires all required sources and targets to pass their configured
validation level. `WARN` is allowed only for optional-target or non-required
policy findings. Required-source or required-target failure produces `FAIL`.

### 6.3 Atomic state

Manifests, receipts, status, and journal records are written to a
same-filesystem temporary file with restrictive permissions, synchronized, and
atomically renamed. A partially written final JSON file is never valid state.

## 7. Adapter contracts

Adapters are selected through a closed registry. Configuration cannot load
arbitrary modules or execute arbitrary operator-supplied shell commands.

### 7.1 Source adapter

```typescript
interface SourceAdapter {
  readonly type: string;
  preflight(context: SourceContext): Promise<SourcePreflight>;
  capture(context: CaptureContext): Promise<CapturedSource>;
  validateCapture(context: ValidationContext): Promise<SourceValidation>;
  restore(context: RestoreContext): Promise<RestoredSource>;
  validateRestore(context: RestoreValidationContext): Promise<SourceValidation>;
}
```

All methods receive cancellation and deadline signals. Adapter output is
structured; stdout parsing is isolated inside the adapter and bounded.

### 7.2 PostgreSQL source

The PostgreSQL adapter must:

- connect using a secret file, not credentials in command arguments;
- record server major version and client tool version;
- use a custom-format logical dump unless a documented topology requires
  another format;
- default to ownership- and ACL-neutral export flags;
- write to an exclusive backup-set staging path;
- fail on non-zero exit or an empty artifact;
- validate with `pg_restore --list`;
- record SHA-256 and byte size;
- restore only into an explicitly supplied empty verification database;
- run configured invariant queries without exposing row values.

It must never delete, create, or overwrite a production database.

PostgreSQL sources may explicitly declare `exclude_table_data`: one to 64
unique, exact lowercase `schema.table` names. Wildcards, free-form command
arguments and unqualified names are refused by the shared configuration schema.
The adapter passes `--exclude-table-data=<name>` for each declared table; schema,
constraints and ordinary business data remain in the custom dump. Omission
preserves normal full-data capture. V2 jobs reuse the same source definition.
The complete selection participates in configuration identity and is copied to
the local captured-source manifest/receipt as `excluded_table_data`.

Sources with non-bypass backup roles may opt into `row_security_tables`: one
to 256 exact qualified table names whose data is retained. This bound covers
Core's observed 178-table RLS surface; it does not permit a partial selection. Before any dump, the
adapter queries only PostgreSQL schema/role metadata and requires this list to
match every non-excluded RLS table. Each must be fully readable through an
applicable permissive literal `USING (true)` SELECT/ALL policy, without an
applicable restrictive policy (or a native owner/bypass path). Unclassified,
filtered, missing or inaccessible tables fail with
`POSTGRES_ROW_SECURITY_UNQUALIFIED`; they cannot become a successful partial
backup. Excluded private data remains excluded regardless of its read policy.

This opt-in passes `--enable-row-security --inserts`, retaining custom format,
neutral ownership/ACL flags and exact exclusions. Both table selections enter
configuration identity and the local captured-source manifest. An adopter must
prove a real dump/restore preserves business/protected rows and contains no
excluded temporary rows. Native backup SELECT used for schema locks may be
confined by forced RLS so it exposes no private data; runtime key access stays
ungranted. No superuser/BYPASSRLS permission is added. See the
[PostgreSQL16 option contract](https://www.postgresql.org/docs/16/app-pgdump.html)
for the row-security and INSERT restore behavior. Absence preserves the existing
strict full-data dump behavior. This adds no operational activation.

RecordCollector uses this boundary for temporary detail, pseudonym keys,
memberships and private drafts. Its producer owns the exact table inventory and
must qualify a native dump/restore before activating capture. This option alone
does not classify an application, change a deployed job or erase existing
backups, WAL, snapshots or provider copies. The RecordCollector
[combined plan](https://github.com/GoldenIsy/saas-isyreport/blob/main/docs/record-collector/IMPLEMENTATION_PLAN.md)
owns that staged adoption and the real-user activation hold.

### 7.3 MinIO/S3 source

The default object-source adapter captures through the S3 API into protected
staging. It must:

- list configured buckets/prefixes with bounded pagination;
- capture object bytes and required metadata;
- detect changes during transfer where provider metadata permits;
- create an inventory with redacted key identity, size, version/etag when
  available, and content checksum when available;
- reject partial or unbounded provider listings;
- validate inventory and staged files before snapshotting;
- restore only to an isolated bucket or prefix;
- compare restored inventory without exposing sensitive object names.

Raw live MinIO volume backup is forbidden by default. A separate adapter may
enable it only after proving source quiescence and successful startup/readback
from the captured MinIO storage layout.

### 7.4 Filesystem source

The filesystem adapter must:

- accept configured absolute roots mounted read-only;
- reject roots overlapping state, staging, secrets, cache, or repositories;
- apply explicit include/exclude rules;
- define symlink and cross-filesystem behavior;
- record file count, total bytes, and a redacted root identity;
- restore only below an explicit empty output root.

### 7.5 Cross-source consistency

Multi-source backup cannot claim application consistency without a configured
and qualified strategy:

- `quiesced`: a reviewed application interface pauses relevant writes,
  capture runs, and a finally path resumes writes;
- `ordered-postgres-before-objects`: allowed only when an application contract
  proves referenced objects are durable and immutable before the database
  reference commits;
- `independent`: sources share a reporting ID but no consistency claim;
  forbidden when recovery requires paired state.

The deployment adapter owns consistency entry and exit. It cannot use the
Docker socket. Failure to resume a quiesced application is critical even if
capture succeeded.

Configured v2 jobs now support `consistency: { strategy: quiesced, socket,
token_file, max_pause_seconds }`. It is omitted by default and adds no dependency
to existing v1 or unconfigured v2 consumers. The application socket uses bearer
file authentication and JSON POST `/v1/captures` and `/v1/captures/resume`.
Both requests carry `schema: isy.backup.capture/v1`, a unique UUID `capture_id`
and `lease_seconds`; acknowledgements contain exactly `schema`, the same
`capture_id` and `state: PAUSED` or `RESUMED` respectively. The application owns
the bounded pause lease and must automatically release it if the caller dies.
It must reject completion after lease expiry instead of returning RESUMED for
a capture that lost its pause. Resume is idempotent for the capture identity.

The coordinator enters before capturing sources and attempts resume in finally,
including after failed entry/capture. Confirmed resume precedes all target uploads.
The staged manifest records the acknowledged strategy/state/capture identity.
For an archive-enabled production job, `consistency.archive_references: true`
also requests POST `/v1/captures/archive-references` before capturing sources,
with the same request identity/authentication. While that capture is paused,
the application returns exactly `{schema: isy.archive.requirements/v1,
capture_id, roots: [{tenant_id, root}]}`. Roots are immutable lowercase SHA-256
package fingerprints owned by the tenant; payloads, credentials and application
catalogs are excluded. The coordinator validates the response and includes
`archive_requirements` (schema/roots) under manifest.consistency. Invalid or
unavailable requirements fail the job with CAPTURE_REFERENCES_FAILED and still
attempt resume. The option requires the enabled production-data archive job.
It is off for backup-only and generic consumers that do not select it.
Recording dependencies alone does not qualify archive pairing/rotation; those
operations must check them against a restored verified archive capture.
Failure to confirm pause/resume prevents target upload and produces safe
CAPTURE_PAUSE_FAILED/CAPTURE_RESUME_FAILED job status through existing telemetry.
The focused devbranch ARCH-06 fixture qualifies the actual Core write pause and
PostgreSQL/MinIO recovery with synthetic current data. Full Core business-schema
recovery, archive pairing and rotation are separately qualified by their owners.

### 7.6 Target adapter

```typescript
interface TargetAdapter {
  readonly type: string;
  preflight(context: TargetContext): Promise<TargetPreflight>;
  initialize(context: TargetContext): Promise<RepositoryIdentity>;
  snapshot(context: SnapshotContext): Promise<TargetSnapshot>;
  check(context: CheckContext): Promise<TargetValidation>;
  readback(context: ReadbackContext): Promise<TargetValidation>;
  restore(context: TargetRestoreContext): Promise<RestoredSnapshot>;
  retain(context: RetentionContext): Promise<RetentionResult>;
}
```

Target adapters construct Restic arguments and a sanitized child environment.
Credentials cannot appear in process arguments.

The first target registry contains:

- `filesystem`;
- `sftp`;
- `s3` for AWS S3, MinIO, and qualified compatible providers;
- `rest-server`;
- `rclone` for pCloud, WebDAV, and later qualified remotes.

The rclone adapter uses a dedicated configuration directory per target. It
cannot share writable `rclone.conf` files between targets or deployments.
pCloud EU/US API host selection is explicit and tested during setup.

Repository initialization is never implicit during scheduled backup. It is an
explicit `repository init` operation with its own receipt.

## 8. Backup workflow

1. Acquire the deployment mutation lock.
2. Create the backup-set journal and protected staging directory.
3. Validate source, target, recovery-key, disk-space, and parent preconditions.
4. Enter the configured consistency strategy.
5. Capture required sources in the strategy-defined order.
6. Validate sources and write the immutable capture manifest.
7. Exit the consistency strategy in a guaranteed finally path.
8. Snapshot the manifest and artifacts into each target repository.
9. Record target results independently.
10. Run configured repository and readback validation.
11. Compute `PASS`, `WARN`, or `FAIL` from required semantics.
12. Atomically publish final receipt and status.
13. Report the result to the parent.
14. Remove plaintext staging according to diagnostics policy; successful
    staging is removed immediately by default.
15. Release the lock.

Target concurrency is allowed only after qualification proves safe resource and
result isolation. Version 1 executes targets sequentially.

## 9. Verification and restore

### 9.1 Repository checks

Metadata checks run independently per repository. Data checks use a rotating
subset so the complete repository is covered within a bounded cycle. The cycle
position advances only after a passing check.

After `restic backup`, the target adapter resolves the immutable snapshot from
repository state using the run's unique backup-set tag. It requires exactly one
match. A snapshot ID in Restic's bounded command output is cross-checked when
present; an abbreviated ID is accepted only as a unique prefix of the full
repository ID. Receipts store the full ID. This keeps verbose progress output
or output truncation from discarding snapshot identity evidence.

### 9.2 Readback

Readback reads actual encrypted repository data through the configured provider
and validates it through Restic. Provider metadata or an upload response alone
cannot satisfy readback.

### 9.3 Restore tests

1. Select the newest eligible passing snapshot.
2. Restore into a newly created isolated output root.
3. Validate manifest and source artifacts.
4. Restore PostgreSQL into an isolated disposable database and run invariants.
5. Restore object data into an isolated bucket/prefix or validate locally,
   according to deployment policy.
6. Publish a receipt bound to backup-set and snapshot identities.
7. Delete isolated state only after the receipt is durable.

Automated restore tests cannot point at production database names, buckets,
prefixes, or filesystem roots.

The automated PostgreSQL verifier does not receive superuser credentials. It
parses the archive's complete table of contents and restores ordinary schema,
data, indexes, and constraints. Event-trigger entries are retained in the
archive but omitted from execution in the disposable verifier because
PostgreSQL reserves their creation for superusers. A full disaster restore uses
the database administrator and restores those privileged entries.

## 10. Local state and naming

```text
/etc/isy-backup/config.yml         read-only configuration
/run/secrets/                      read-only runtime secrets
/run/isy-backup/control.sock       optional local read-only agent interface
/var/lib/isy-backup/journal/       operation journal
/var/lib/isy-backup/receipts/      final receipts
/var/lib/isy-backup/manifests/     capture manifests
/var/lib/isy-backup/restore-tests/ restore receipts
/var/lib/isy-backup/staging/       protected temporary plaintext
/var/cache/isy-backup/restic/      Restic cache
/var/cache/isy-backup/rclone/      provider cache when required
```

State and cache use separate mounts. Staging and state are mode `0700` and
owned by the runtime UID. Secret mounts are never copied into state.

Operational artifacts follow the product contract's deployment/date/ID layout.
Protocol timestamps are RFC 3339 UTC. Human display may localize time, but
identities and stored receipts never use local time.

## 11. Receipt and protocol contracts

### 11.1 Final receipt

`schemas/receipt.schema.json` requires at least:

```json
{
  "schema": "isy.backup.receipt/v1",
  "operation": "backup",
  "deployment": "profilectric",
  "environment": "production",
  "backup_set_id": "profilectric-20261031T073000Z-4f29c0d8",
  "result": "PASS",
  "started_at": "2026-10-31T07:30:00Z",
  "completed_at": "2026-10-31T07:42:00Z",
  "config_sha256": "<64 lowercase hex>",
  "image": {
    "version": "1.0.0",
    "source_revision": "<git sha>",
    "digest": "sha256:<64 lowercase hex>"
  },
  "sources": [],
  "targets": [],
  "verification": [],
  "findings": []
}
```

Schemas bound array sizes and string lengths. Findings contain stable code,
phase, owner, redacted detail, and next safe action. Raw provider responses and
secret-bearing command lines are forbidden.

### 11.2 Heartbeat

`isy.backup.heartbeat/v1` includes:

- deployment and environment;
- monotonic sequence within one runtime instance;
- runtime instance UUID;
- observed UTC timestamp;
- image and redacted configuration identities;
- state: `STARTING`, `READY`, `RUNNING`, `DEGRADED`, or `STOPPING`;
- last attempt and successful operation timestamps;
- freshness timestamps per required target;
- last readback and restore-test success;
- current operation ID when present;
- latest stable finding codes only.

The parent authenticates deployment identity, rejects stale replays, and treats
silence as failure after its deadline. The agent cannot mark itself externally
healthy merely by sending a heartbeat; the parent computes freshness.

### 11.3 Installation-agent boundary

The backup service does not deliver to the SaaS parent. With explicit control
configuration it exposes bounded read-only evidence on an owner/group-restricted
Unix socket. The installation agent copies accepted evidence into its own
durable public-transport outbox. Backup success never depends on the socket,
the installation agent, or SaaS availability. The socket has no generic API,
public listener, SaaS credential, provider credential, Docker socket, or
mutation route in the read-only phase.

## 12. Slack boundary

The agent emits structured state; it does not format Slack messages as its
primary path. The monitoring parent owns:

- freshness evaluation;
- deduplication and grouping;
- first-failure notification;
- rate-limited reminders;
- recovery notification;
- Slack routing and formatting;
- optional summaries.

The existing Slack bridge should adapt to the parent event contract rather than
being duplicated here. A direct webhook fallback is disabled by default and can
report explicit local failures only. It cannot satisfy absence monitoring.

## 13. Commands and exit codes

Commands are non-interactive except `provider login`. Each supports structured
JSON and redacted human output.

| Exit | Meaning |
| ---: | --- |
| 0 | Operation passed |
| 2 | Configuration or invocation invalid |
| 3 | Preflight or dependency unavailable |
| 4 | Capture failed |
| 5 | Required target or snapshot failed |
| 6 | Verification or restore failed |
| 7 | Retention failed |
| 8 | Lock unavailable or conflicting operation active |
| 9 | Required monitoring delivery failed |
| 10 | Interrupted before completion |

Automation consumes JSON receipts rather than inferring detailed cause only
from the numeric exit code.

`provider login` writes only to an explicit protected output directory, refuses
overwrite without a replace flag, and never prints a token.

## 14. Security implementation

The runtime image must:

- use a numeric non-root UID/GID;
- support a read-only root filesystem;
- set `no-new-privileges`;
- require no added capability for normal operation;
- exclude build toolchains from the final stage;
- invoke child processes without shell interpolation;
- pass secrets through files or sanitized environments only when unavoidable;
- redact known secret values and credential-shaped fields before logging;
- cap captured stdout, stderr, and provider response sizes;
- reject symlink escapes from staging, restore, secret, and source roots;
- treat repository content as data, never executable input;
- disable core dumps by default.

Network policy should permit only configured sources, targets, DNS, time, and
the parent. Provider login is a separate operator workflow and may use broader
temporary egress.

## 15. Image build and publication

The multi-stage build pins:

- base images by digest;
- Node.js runtime by digest;
- Restic version and checksum;
- rclone version and checksum;
- Resticprofile version and checksum;
- PostgreSQL client major version;
- object-transfer client version when required.

CI fails when a checksum, architecture artifact, license inventory, or expected
version is missing. `isy-backup version --json` reports all embedded versions.

Release publication must:

1. run unit, contract, integration, restore, and security checks;
2. build supported architectures from the reviewed commit;
3. generate SBOM and provenance;
4. scan the final image and disposition blocking findings;
5. sign the image or publish registry-verifiable provenance;
6. publish semantic-version and immutable digest references;
7. record the previous qualified digest for rollback;
8. never use `latest` as production authority.

## 16. Test and qualification contract

Detailed scenario ownership and evidence requirements are defined in
[`TESTING_CONTRACT.md`](TESTING_CONTRACT.md). The requirements below are the
implementation boundary that document expands.

### 16.1 Unit tests

Unit tests cover schema rejection, identifiers, paths, state transitions,
required/optional aggregation, identity hashes, atomic writes, error mapping,
redaction, heartbeat projections, schedules, and locks.

### 16.2 Adapter contract tests

Every adapter uses the same controlled contract cases for success,
authentication rejection, timeout, cancellation, partial output, malformed or
oversized output, interruption, retry, redaction, isolated restore, and cleanup.

### 16.3 Local integration tests

An isolated Compose qualification stack contains:

- PostgreSQL with deterministic fixtures;
- MinIO with deterministic objects;
- the candidate backup image;
- local filesystem and MinIO/S3 target repositories;
- isolated restore PostgreSQL and MinIO targets;
- a fake parent recording authenticated heartbeat/events.

It proves backup, multi-target behavior, readback, restore, retention, missing
credentials, target outage, source outage, interruption, cleanup, and parent
delivery recovery.

### 16.4 Live provider qualification

Live tests are opt-in and secret-backed. They use dedicated disposable paths or
accounts and never Plex or production repositories. A qualification records
provider/region, tool versions, credential scope description, initialization,
backup, interruption, check, readback, restore, retention, cleanup, known
limitations, and qualification expiry.

pCloud qualification covers the EU API host, OAuth setup, shared-folder
visibility when claimed, upload, readback, restore, and credential replacement.

### 16.5 Failure paths

Before production, tests exercise container termination during capture/upload,
full staging disk, invalid repository password, revoked provider token, required
and optional target outages, corrupted capture, damaged repository data, stale
locks, parent outage/recovery, externally detected heartbeat silence, and a
restore target colliding with a protected production identity.

## 17. Rollout and migration

### 17.1 Order

1. Isolated local qualification.
2. IsyReport development with local and test pCloud targets.
3. Central IsyDocs after development qualification.
4. One explicitly selected Profilectric/on-premise pilot.
5. Remaining on-premise deployments individually.

Plex is excluded from every stage.

### 17.2 Parallel observation

The new service runs without disabling the incumbent backup. The observation
window must prove scheduled success, required-target success, heartbeat and
absence alerts, Slack failure/recovery, remote readback, isolated restore, and
no secret or customer-data leakage.

### 17.3 Cutover

Cutover requires explicit deployment approval and a receipt naming:

- candidate image digest and configuration identity;
- source and target identities;
- last incumbent successful backup;
- candidate backup and restore-test receipts;
- parent-monitor readiness;
- rollback command and previous authority.

Only after cutover may the incumbent schedule be disabled. Existing backups and
credentials remain until their recovery period expires. Credential revocation
requires separate explicit authorization.

### 17.4 Rollback

Rollback restores the previous qualified digest or re-enables the incumbent
schedule. Incident rollback cannot delete candidate repositories, receipts, or
credentials. Cleanup is a later explicit operation.

## 18. Definition of done for version 1

Version 1 is complete only when:

1. Configuration, manifest, receipt, status, and heartbeat schemas are
   versioned and tested.
2. `serve`, `doctor`, `backup`, `check`, `snapshots`, `restore`, `restore-test`,
   `retention`, `status`, and `version` are implemented.
3. PostgreSQL, MinIO/S3, and filesystem sources satisfy their contracts.
4. Filesystem, SFTP, S3/MinIO, and pCloud targets are qualified.
5. Required/optional multi-target semantics are proven.
6. Recovery-key proof, checks, rotating readback, and isolated restore tests
   are operational.
7. Parent heartbeats detect a stopped container and stale backups.
8. Slack produces first-failure, rate-limited reminder, and recovery messages.
9. Security, redaction, interruption, and rollback tests pass.
10. A signed/provenanced digest-pinned image is published to GHCR.
11. Development completes parallel observation and cutover gates.
12. Setup, login, recovery, upgrade, and rollback runbooks are exercised.

Code completion without restore, absence-detection, and deployment proof does
not satisfy version 1.

## 19. Deferred work

Deferred unless a concrete deployment requires it:

- database engines other than PostgreSQL;
- Kubernetes operators;
- a graphical management UI;
- centrally stored customer provider credentials;
- cross-customer repository sharing;
- automatic provider-account creation;
- automatic destructive repository repair;
- use for Plex media.

Deferred work must extend versioned adapters and schemas rather than bypassing
this contract.

## Vaultwarden source and local authorization extension (2026-11-02)

The implemented `vaultwarden` source configuration has `id`, `type`, `required`
and read-only `root`, with the same source/state/repository/restore collision
rules as filesystem sources. Node's pinned SQLite backup API captures the
running WAL database. Data-version changes or differing before/copy/after file
inventories reject a capture attempt; three attempts and a 60-second SQLite
snapshot deadline bound contention. Captured databases are converted to DELETE
journal mode, integrity checked, and validated against attachment/send files.
This is a stable-window strategy, not an atomic filesystem snapshot or a claim
of write quiescence. The owning deployment qualifies it with concurrent-write
and isolated restore tests. Database contents and configuration never enter
capture diagnostics. Restore validation repeats the application invariants.

Optional `service.status_token_file` authenticates private HTTP status requests;
optional `service.apply_retention` enables receipt-backed retention after a
passing backup with no runtime findings. Restore-proof heartbeat fields are
bound to the current configuration and configured restore-test target.

Vaultwarden's owner overrides the preferred external-monitor topology for
that deployment only. Its separate local watchdog owns email and authorizes
private HTTP ingress. A healthy backup permits access. With unhealthy backup
protection, access requires successful SMTP submission for that exact incident
plus a currently accepted recipient envelope route. Missing/stale watchdog
verdicts, failure of both protection and email, and unavailable authorization
upstream block access. No Docker socket or cloud secrets reach the watchdog.
A whole-host outage remains undetectable until the host returns; no remote
absence-detection guarantee is claimed. The Vaultwarden runbook owns this
explicit tradeoff and operator recovery.


## Archive-enabled matching recovery and guarded retention

The extension's F08/F10 implementation reads recovery metadata directly from the
encrypted repositories. `restic snapshots --json` supplies full immutable IDs and
snapshot root paths; `restic dump` reads the bound manifest and archive pin. The
snapshot's host/tag, configured required sources, manifest deployment/identity
and pin digest are checked. Typed metadata reads have a bounded32MiB output;
ordinary diagnostics remain bounded64KiB and use existing credential redaction.
There is no second local history catalog or changed v1 manifest/retention meaning.

`restore-pair` selects an exact owned production snapshot, obtains its paused
requirements, and selects the newest covering archive snapshot (or verifies an
explicit one). Both sources restore only into a new protected quarantine. Source
hashes/inventories and every archive package/blob are verified, then required
roots are checked against the actual restored archive. Success writes the private
paired receipt and archive restore-test evidence for that exact snapshot. It
qualifies restored backup artifacts, not an application database cutover.

Archive retention unions all retained production roots and all previously backed-
up permanent package roots. It must retain a covering offsite point with current-
config successful independent restore evidence. It also retains explicit
`isy-backup-hold` tagged points. Native Restic policy preview supplies candidates;
only owned, unprotected IDs enter explicit forget/prune. Manual archive forget
uses the same guard. Missing proof/coverage fails before deletion. Neither owner
removes primary archive packages or production snapshots. V1 and backup-only
retention keep their existing behavior. The existing per-job mutation lock,
retention receipt and observation finding-code mechanisms own execution/status.

`archive/protection.ts` exposes the same covering-point selection to the private
application server. `operations/jobRetention.ts#readProtectedArchiveSnapshot`
owns selection and returns its exact pin, restore proof and protected IDs to
both retention and this read-only port. The server uses the existing bearer/
tenant boundary and a bounded request of exact package IDs/roots; the permanent
`ArchiveStore` verifies those local bytes directly, without the recovery fallback.
Core validates the closed response and descriptor digest and rejects filesystem
coverage as offsite protection. The extension contract owns the wire shape.
This adds no scheduler, repository, policy or application removal authority.
The selector uses each exact snapshot's latest matching-config verification
outcome; a newer failure cannot be bypassed by selecting an older PASS.

The v2 scheduler now honors `service.apply_retention` after the job backup and
any due restore verification. A retention FAIL degrades the observation through
that job's finding codes without rewriting its successful backup result. SaaS
receives the existing retention receipt kind and safe code; no content, tenant
roots, directories or provider credentials are added to its payload.


## Optional application archive recovery

F09 uses `archive.recovery` only when selected. The serial bounded queue persists
private client/tenant-bound requests under UUID directories, resumes interrupted
work, restores the selected tenant subtree through Restic include selection and
verifies every package/root/blob against the encrypted pin before READY. Result
and status access require the same authorized client and tenant. TTL removes only
request quarantine; no content promotion, primary repair or repository deletion.
Existing read/list APIs can serve that client's READY tenant copy. Private audit
includes recovery ID; SaaS receives no request/tenant/package IDs or paths.

The existing `archive-coverage.json` retains minimal `required_packages`
fingerprints as a completeness witness. Recovery merges missing primary roots;
archive capture must satisfy all required roots before publishing full protection.
A prototype witness without the required field fails explicitly, never silently
resets the protected corpus. Aggregate recovery/repair status uses the existing
archive observation; a complete verified capture clears primary-repair attention.
