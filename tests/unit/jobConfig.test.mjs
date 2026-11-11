import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { parse } from 'yaml';
import { loadConfig } from '../../dist/config/load.js';
import { loadServiceConfig, resolveJob } from '../../dist/config/jobs.js';
import { fixture, writeConfig } from '../helpers/fixture.mjs';
import { jobFixture } from '../helpers/jobs.mjs';

test('ARCH-01 supplied backup-only and archive-enabled examples validate with mounted fixture secrets', () => {
  const value = fixture();
  try {
    function localize(item) {
      if (Array.isArray(item)) return item.map(localize);
      if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).map(([key, entry]) => [key, localize(entry)]));
      if (typeof item === 'string' && item.startsWith('/')) {
        const local = path.join(value.root, item);
        if (item.startsWith('/run/secrets/')) {
          fs.mkdirSync(path.dirname(local), { recursive: true });
          fs.writeFileSync(local, 'synthetic-' + path.basename(local), { mode: 0o600 });
        }
        return local;
      }
      return item;
    }
    for (const [name, count] of [['backup-only', 1], ['archive-enabled', 2]]) {
      const config = localize(parse(fs.readFileSync(`config/${name}-v2.example.yml`, 'utf8')));
      const file = path.join(value.root, name + '.json');
      fs.writeFileSync(file, JSON.stringify(config));
      assert.equal(loadServiceConfig(file).config.jobs.length, count);
    }
  } finally { value.cleanup(); }
});

test('ARCH-01 existing v1 backup-only configuration is unchanged', () => {
  const value = fixture();
  try {
    const file = writeConfig(value);
    assert.deepEqual(loadServiceConfig(file), loadConfig(file));
    assert.equal(fs.existsSync(value.state), false);
    assert.equal(fs.existsSync(value.staging), false);
  } finally { value.cleanup(); }
});

test('ARCH-01 archive omitted or false needs only the normal job and no archive resources', () => {
  const value = jobFixture();
  try {
    for (const extra of [{}, { archive: { enabled: false } }]) {
      const loaded = loadServiceConfig(value.write({ ...value.config, ...extra }));
      const selected = resolveJob(loaded);
      assert.equal(selected.jobId, 'production-data');
      assert.equal(selected.config.sources[0].root, value.source);
      assert.equal(fs.existsSync(value.archiveRoot), false);
      assert.equal(fs.existsSync(value.state), false);
    }
  } finally { value.cleanup(); }
});

test('ARCH-01 explicit opt-in separates job sources, repositories and execution directories', () => {
  const value = jobFixture(true);
  try {
    const loaded = loadServiceConfig(value.write());
    const production = resolveJob(loaded, 'production-data');
    const archive = resolveJob(loaded, 'revision-archive');
    assert.equal(loaded.config.archive.enabled, true);
    assert.equal(production.config.sources[0].root, value.source);
    assert.equal(archive.config.sources[0].root, value.archiveRoot);
    assert.notEqual(production.config.state_directory, archive.config.state_directory);
    assert.notEqual(production.config.staging_directory, archive.config.staging_directory);
    assert.notEqual(production.config.targets[0].repository, archive.config.targets[0].repository);
    assert.notEqual(production.config.targets[0].password_file, archive.config.targets[0].password_file);
    assert.equal(archive.sha256, loaded.sha256);
    assert.equal(archive.config.service.backup_interval_seconds, 86400);
    assert.equal(fs.existsSync(value.archiveRoot), false);
    assert.throws(() => resolveJob(loaded), { code: 'INVOCATION_INVALID', phase: 'invocation', message: /job selection is required/ });
    assert.throws(() => resolveJob(loaded, 'unknown'), { code: 'INVOCATION_INVALID', phase: 'invocation', message: /job is not configured/ });
  } finally { value.cleanup(); }
});

test('ARCH-01 enabled archive requires both jobs and rejects overlapping repositories', () => {
  const value = jobFixture(true);
  try {
    assert.throws(() => loadServiceConfig(value.write({ ...value.config, jobs: [value.config.jobs[0]] })), { code: 'CONFIG_INVALID', phase: 'config', message: /archive requires production-data and revision-archive/ });
    const bad = structuredClone(value.config);
    bad.jobs[1].targets[0].repository = bad.jobs[0].targets[0].repository + '/nested';
    assert.throws(() => loadServiceConfig(value.write(bad)), /repositories must not overlap/);
    assert.equal(fs.existsSync(value.state), false);
  } finally { value.cleanup(); }
});

test('ARCH-01 disabled archive cannot enable a hidden archive job', () => {
  const value = jobFixture(true);
  try {
    assert.throws(() => loadServiceConfig(value.write({ ...value.config, archive: { enabled: false } })), { code: 'CONFIG_INVALID', phase: 'config', message: /archive job requires explicit archive activation/ });
    const onlyArchive = { ...value.config, jobs: [value.config.jobs[1]] };
    assert.throws(() => loadServiceConfig(value.write(onlyArchive)), { code: 'CONFIG_INVALID', phase: 'config', message: /archive requires production-data and revision-archive/ });
    const duplicate = { ...value.config, jobs: [value.config.jobs[0], value.config.jobs[0]] };
    assert.throws(() => loadServiceConfig(value.write(duplicate)), { code: 'CONFIG_INVALID', phase: 'config', message: /duplicate backup job id/ });
  } finally { value.cleanup(); }
});
