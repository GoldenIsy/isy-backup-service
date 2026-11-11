import fs from 'node:fs';
import path from 'node:path';
import { fixture, secret } from './fixture.mjs';

export function jobFixture(archiveEnabled = false) {
  const value = fixture();
  const archiveRoot = path.join(value.root, 'archive');
  const target = (id, password) => ({
    id: 'offsite', type: 'filesystem', required: true,
    repository: path.join(value.root, 'repositories', id), password_file: password,
    cache_directory: path.join(value.root, 'cache', id), verification: 'read-data',
    retention: { keep_daily: 7 }
  });
  const production = {
    id: 'production-data', interval_seconds: 86400,
    sources: [{ id: 'files', type: 'filesystem', required: true, root: value.source }],
    targets: [target('Production Data', value.password)]
  };
  const config = {
    schema: 'isy.backup.config/v2', deployment: 'test-deployment', environment: 'test',
    state_directory: value.state, staging_directory: value.staging, jobs: [production]
  };
  if (archiveEnabled) {
    config.archive = {
      enabled: true, root: archiveRoot, socket: path.join(value.root, 'archive.sock'),
      max_unprotected_age_seconds: 86400,
      clients: [{ id: 'test-app', token_file: secret(value.root, 'archive-client', 'synthetic-client-token'), tenants: ['tenant-a', 'tenant-b'] }]
    };
    config.jobs.push({
      id: 'revision-archive', interval_seconds: 86400,
      sources: [{ id: 'archive', type: 'filesystem', required: true, root: archiveRoot }],
      targets: [target('Revision Archive', secret(value.root, 'archive-password', 'synthetic-archive-password'))]
    });
  }
  return { ...value, archiveRoot, config, write(candidate = config) {
    const file = path.join(value.root, 'jobs.yml');
    fs.writeFileSync(file, JSON.stringify(candidate));
    return file;
  } };
}

/** Existing tool image, private fixture mount, no network or image build. */
export async function resticForFixture(value) {
  if(process.env.ARCHIVE_TEST_RESTIC)return process.env.ARCHIVE_TEST_RESTIC;
  const {executable}=await import('./fixture.mjs');
  if(!process.env.ISY_CAPTURE_TOOL_IMAGE)throw new Error('cached Restic tool image is required');
  return executable(value.root,'restic-tool',`#!/usr/bin/env node
const cp=require('node:child_process');
const r=cp.spawnSync('docker',['run','--pull','never','--rm','--network','none','--user',${JSON.stringify(process.getuid()+':'+process.getgid())},
 '--mount',${JSON.stringify('type=bind,src='+value.root+',dst='+value.root)},
 ...['RESTIC_PASSWORD_FILE','RESTIC_CACHE_DIR','TMPDIR'].flatMap(k=>process.env[k]?['--env',k]:[]),
 '--entrypoint','restic',${JSON.stringify(process.env.ISY_CAPTURE_TOOL_IMAGE)},...process.argv.slice(2)],{stdio:'inherit',env:process.env});
process.exit(r.status??1);
`);
}
