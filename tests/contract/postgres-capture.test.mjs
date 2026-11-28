import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { capturePostgres } from '../../dist/adapters/sources/postgres.js';
import { loadConfig } from '../../dist/config/load.js';
import { executable, fixture, writeConfig } from '../helpers/fixture.mjs';

const excluded = ['app.record_collector_record', 'app.record_collector_window_key'];
const postgres = value => ({ id: 'database', type: 'postgres', required: true,
  host: 'synthetic.invalid', port: 5432, database: 'synthetic', username: 'synthetic', password_file: value.password });

test('PostgreSQL data exclusions are explicit exact table names and part of configuration identity', () => {
  const value = fixture();
  try {
    const source = postgres(value);
    const original = loadConfig(writeConfig(value, { sources: [source] }));
    const selected = loadConfig(writeConfig(value, { sources: [{ ...source, exclude_table_data: excluded }] }));
    assert.deepEqual(selected.config.sources[0].exclude_table_data, excluded);
    assert.notEqual(selected.sha256, original.sha256);
    assert.throws(() => loadConfig(writeConfig(value, { sources: [{ ...source, exclude_table_data: ['app.*'] }] })), /configuration/u);
  } finally { value.cleanup(); }
});

test('PostgreSQL capture omits only declared table data, preserves schema flags and records the selection', async () => {
  const value = fixture();
  try {
    const argumentsFile = path.join(value.root, 'dump-arguments.json');
    const dump = executable(value.root, 'pg-dump-fixture', `#!/usr/bin/env node
const fs=require('node:fs'),args=process.argv.slice(2);
fs.writeFileSync(${JSON.stringify(argumentsFile)},JSON.stringify(args));
fs.writeFileSync(args[args.indexOf('--file')+1],'synthetic dump');
`);
    const restore = executable(value.root, 'pg-restore-fixture', `#!/usr/bin/env node
process.stdout.write('synthetic table-of-contents');
`);
    for (const selection of [undefined, excluded]) {
      const sourceDirectory = path.join(value.root, selection ? 'selected' : 'ordinary');
      fs.mkdirSync(sourceDirectory);
      const source = { ...postgres(value), ...(selection ? { exclude_table_data: selection } : {}) };
      const captured = await capturePostgres(source, sourceDirectory, { pg_dump: dump, pg_restore: restore });
      const args = JSON.parse(fs.readFileSync(argumentsFile, 'utf8'));
      assert.deepEqual(args.filter(arg => arg.startsWith('--exclude-table-data=')), (selection ?? []).map(table => `--exclude-table-data=${table}`));
      assert.equal(args.includes('--exclude-table'), false);
      assert.equal(args.includes('--format=custom'), true);
      assert.equal(captured.result, 'PASS');
      assert.deepEqual(captured.excluded_table_data, selection);
    }
  } finally { value.cleanup(); }
});

test('explicit row-security capture qualifies full-read policy before dumping and preserves the mode in its manifest', async () => {
  const value=fixture();
  try {
    const table='app.record_collector_release', argumentsFile=path.join(value.root,'rls-arguments.json');
    const psql=executable(value.root,'psql-fixture',`#!/usr/bin/env node
process.stdout.write(JSON.stringify([{relation:'${table}',full_read:true}]));
`);
    const dump=executable(value.root,'rls-dump-fixture',`#!/usr/bin/env node
const fs=require('fs'),args=process.argv.slice(2);fs.writeFileSync(${JSON.stringify(argumentsFile)},JSON.stringify(args));fs.writeFileSync(args[args.indexOf('--file')+1],'synthetic qualified dump');
`);
    const restore=executable(value.root,'rls-restore-fixture',`#!/usr/bin/env node
process.stdout.write('synthetic catalog');
`);
    const source={...postgres(value),exclude_table_data:excluded,row_security_tables:[table]};
    const configured=loadConfig(writeConfig(value,{sources:[source]}));
    assert.deepEqual(configured.config.sources[0].row_security_tables,[table]);
    const result=await capturePostgres(source,value.root,{psql,pg_dump:dump,pg_restore:restore});
    const args=JSON.parse(fs.readFileSync(argumentsFile,'utf8'));
    assert.ok(args.includes('--enable-row-security'));assert.ok(args.includes('--inserts'));
    assert.deepEqual(result.row_security_tables,[table]);assert.equal(result.result,'PASS');
    fs.rmSync(path.join(value.root,'database.dump'));
    const refused=executable(value.root,'psql-unqualified-fixture',`#!/usr/bin/env node
process.stdout.write(JSON.stringify([{relation:'${table}',full_read:false}]));
`);
    await assert.rejects(capturePostgres(source,value.root,{psql:refused,pg_dump:dump,pg_restore:restore}),{code:'POSTGRES_ROW_SECURITY_UNQUALIFIED'});
    assert.equal(fs.existsSync(path.join(value.root,'database.dump')),false);
    // Current full Core has 178 RLS relations, beyond the former 64-table
    // configuration bound. Qualify the complete declared set, never a subset.
    const tables=Array.from({length:178},(_,index)=>'public.synthetic_rls_'+index);
    const largeSource={...source,row_security_tables:tables};
    const largeConfig=loadConfig(writeConfig(value,{sources:[largeSource]}));
    assert.deepEqual(largeConfig.config.sources[0].row_security_tables,tables);
    const largePsql=executable(value.root,'psql-full-core-size',`#!/usr/bin/env node
process.stdout.write(${JSON.stringify(JSON.stringify(tables.map(relation=>({relation,full_read:true}))))});
`);
    const largeResult=await capturePostgres(largeSource,value.root,{psql:largePsql,pg_dump:dump,pg_restore:restore});
    assert.equal(largeResult.result,'PASS');assert.deepEqual(largeResult.row_security_tables,tables);
  } finally {value.cleanup();}
});
