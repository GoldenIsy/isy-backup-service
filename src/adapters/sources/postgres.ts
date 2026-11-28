import fs from 'node:fs';
import path from 'node:path';
import { BackupError } from '../../domain/errors.js';
import { sha256 } from '../../domain/identity.js';
import type { CapturedSource, PostgresSourceConfig, ToolConfig } from '../../domain/types.js';
import { runCommand } from '../../runtime/process.js';
import { createRedactor } from '../../security/redact.js';
import { readSecret } from '../../config/load.js';

const tableName = /^[a-z_][a-z0-9_]{0,62}\.[a-z_][a-z0-9_]{0,62}$/u;

// RLS must never turn a required full-system backup into a successful partial
// dump. Opt-in adopters declare every included RLS table; inspect schema/role
// metadata only and require an unfiltered SELECT path for the backup identity.
async function qualifyRowSecurity(source: PostgresSourceConfig, tools: ToolConfig,
  redact: (value: string) => string): Promise<void> {
  const expected = source.row_security_tables;
  if (!expected) return;
  const excluded = source.exclude_table_data ?? [];
  const refuse = () => new BackupError('POSTGRES_ROW_SECURITY_UNQUALIFIED', 4,
    'PostgreSQL row-security capture requires the exact declared full-read table policies', 'capture');
  if (!expected.length || expected.length > 256 || new Set(expected).size !== expected.length
    || [...expected,...excluded].some(name => !tableName.test(name))
    || expected.some(name => excluded.includes(name))) throw refuse();
  const literal = (value: string) => "'" + value.replaceAll("'", "''") + "'";
  const rolesApply = `EXISTS(SELECT 1 FROM unnest(p.polroles) role_id
    WHERE CASE WHEN role_id=0 THEN true ELSE pg_has_role(role_id,'USAGE') END)`;
  const sql = `SELECT coalesce(json_agg(qualified ORDER BY relation),'[]'::json) FROM (
    SELECT n.nspname||'.'||c.relname AS relation,has_table_privilege(c.oid,'SELECT') AND (
      r.rolsuper OR r.rolbypassrls OR c.relowner=r.oid AND NOT c.relforcerowsecurity OR (
        EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polcmd IN ('r','*')
          AND p.polpermissive AND pg_get_expr(p.polqual,p.polrelid)='true' AND ${rolesApply})
        AND NOT EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polcmd IN ('r','*')
          AND NOT p.polpermissive AND ${rolesApply}))) AS full_read
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    CROSS JOIN pg_roles r WHERE r.rolname=current_user AND c.relkind IN ('r','p') AND c.relrowsecurity
      AND NOT(n.nspname||'.'||c.relname=ANY(ARRAY[${excluded.map(literal).join(',')}]::text[]))
    ) qualified`;
  const checked = await runCommand(tools.psql ?? 'psql', ['--no-psqlrc','--tuples-only','--no-align',
    '--set','ON_ERROR_STOP=1','--host',source.host,'--port',String(source.port),'--username',source.username,
    '--dbname',source.database,'--command',sql],
  {env:{PGPASSFILE:source.password_file},timeoutMs:30_000,redact});
  if (checked.exitCode !== 0) throw refuse();
  let rows: Array<{relation:string;full_read:boolean}>;
  try { rows = JSON.parse(checked.stdout.trim()); } catch { throw refuse(); }
  if (!Array.isArray(rows) || rows.some(row => row.full_read !== true)
    || JSON.stringify(rows.map(row=>row.relation).sort()) !== JSON.stringify([...expected].sort())) throw refuse();
}

export async function capturePostgres(source: PostgresSourceConfig, sourceDirectory: string, tools: ToolConfig = {}): Promise<CapturedSource> {
  const artifact = path.join(sourceDirectory, 'database.dump');
  const password = readSecret(source.password_file);
  const redactor = createRedactor([password]);
  // This closed query returns only bounded schema/role metadata. Preserve the
  // complete 256-table result for validation; ordinary diagnostics keep 4 KiB.
  await qualifyRowSecurity(source, tools, createRedactor([password], 64 * 1024));
  const dump = await runCommand(tools.pg_dump ?? 'pg_dump', [
    '--host', source.host,
    '--port', String(source.port),
    '--username', source.username,
    '--format=custom',
    '--no-owner',
    '--no-privileges',
    ...(source.row_security_tables ? ['--enable-row-security','--inserts'] : []),
    ...(source.exclude_table_data ?? []).map(table => `--exclude-table-data=${table}`),
    '--file', artifact,
    source.database
  ], { env: { PGPASSFILE: source.password_file }, timeoutMs: 30 * 60_000, redact: redactor });
  if (dump.exitCode !== 0) throw new BackupError('POSTGRES_CAPTURE_FAILED', 4, `PostgreSQL capture failed: ${dump.stderr || 'pg_dump exited unsuccessfully'}`, 'capture');
  const stat = fs.statSync(artifact);
  if (!stat.isFile() || stat.size === 0) throw new BackupError('POSTGRES_CAPTURE_EMPTY', 4, 'PostgreSQL capture produced an empty artifact', 'capture');
  fs.chmodSync(artifact, 0o600);
  const validation = await runCommand(tools.pg_restore ?? 'pg_restore', ['--list', artifact], { timeoutMs: 5 * 60_000, redact: redactor });
  if (validation.exitCode !== 0 || validation.stdout.trim() === '') {
    throw new BackupError('POSTGRES_CAPTURE_INVALID', 4, `PostgreSQL capture validation failed: ${validation.stderr || 'empty catalog'}`, 'capture');
  }
  return {
    id: source.id,
    type: source.type,
    required: source.required,
    result: 'PASS',
    artifact,
    sha256: sha256(fs.readFileSync(artifact)),
    bytes: stat.size,
    ...(source.exclude_table_data ? { excluded_table_data: [...source.exclude_table_data] } : {}),
    ...(source.row_security_tables ? { row_security_tables: [...source.row_security_tables] } : {})
  };
}
