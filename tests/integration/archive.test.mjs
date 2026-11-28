import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ArchiveStore } from '../../dist/archive/store.js';
import { fixture } from '../helpers/fixture.mjs';

test('ARCH-03 archive commits are complete immutable and idempotent', () => {
  const value = fixture();
  try {
    const root = path.join(value.root, 'archive');
    const store = new ArchiveStore(root);
    const content = Buffer.from('reviewed source');
    const blob = store.putBlob('tenant-a', content);
    const manifest = { schema: 'isy.archive.package/v1', package_id: 'document-r00', tenant_id: 'tenant-a',
      entity_id: 'document', generation: 0, predecessor_root: null, metadata: { reason: 'First release' },
      objects: [{ name: 'inputs/source.json', ...blob }] };
    const receipt = store.commitPackage(manifest);
    assert.deepEqual(store.commitPackage(manifest), receipt);
    const replacement = new ArchiveStore(root);
    assert.deepEqual(replacement.readPackage('tenant-a', 'document-r00').manifest, manifest);
    assert.equal(replacement.listPackages('tenant-a', 'document').length, 1);
    assert.equal(replacement.listPackages('tenant-b', 'document').length, 0);
    assert.throws(() => store.commitPackage({ ...manifest, metadata: { reason: 'changed' } }), { code: 'ARCHIVE_PACKAGE_CONFLICT' });
    assert.throws(() => store.commitPackage({ ...manifest, package_id: 'missing', objects: [{ name: 'absent', sha256: 'a'.repeat(64), bytes: 1 }] }), { code: 'ARCHIVE_CONTENT_UNAVAILABLE' });
    assert.equal(store.listPackages('tenant-a').length, 1);
  } finally { value.cleanup(); }
});

test('ARCH-02 local archive survives replacement and reads ordinary verified bytes', () => {
  const value = fixture();
  try {
    const root = path.join(value.root, 'archive');
    const first = new ArchiveStore(root);
    const content = Buffer.from('permanent revision content');
    const blob = first.putBlob('tenant-a', content);
    const replacement = new ArchiveStore(root);
    assert.deepEqual(replacement.readBlob('tenant-a', blob.sha256), content);
    assert.deepEqual(fs.readFileSync(path.join(root, 'tenants', 'tenant-a', 'blobs', blob.sha256)), content);
    assert.equal(blob.bytes, content.length);
    fs.writeFileSync(path.join(root, 'tenants', 'tenant-a', 'blobs', blob.sha256), 'modified');
    assert.throws(() => replacement.readBlob('tenant-a', blob.sha256), { code: 'ARCHIVE_INTEGRITY_FAILED', phase: 'archive' });
  } finally { value.cleanup(); }
});

test('History provider lookup pages and blob ownership rebuild from immutable manifests without ordinary scans', () => {
  const value = fixture();
  try {
    const root = path.join(value.root, 'history-index');
    const store = new ArchiveStore(root);
    const blob = store.putBlob('tenant-a', Buffer.from('shared retained content'));
    for (let generation = 0; generation < 5; generation++) store.commitPackage({
      schema: 'isy.archive.package/v1', tenant_id: 'tenant-a', entity_id: 'document',
      package_id: `revision-${generation}`, generation, predecessor_root: null, metadata: {},
      objects: [{ name: 'input', ...blob }]
    });
    const readPages = target => {
      const result = []; let after = null;
      do {
        const page = target.packagePage('tenant-a', { entityId: 'document', after, limit: 2 });
        result.push(...page.packages); after = page.next;
      } while (after);
      return result;
    };
    const expected = readPages(store);
    assert.equal(expected.length, 5);
    const nativeReadDirectory = fs.readdirSync;
    fs.readdirSync = (...args) => {
      if (String(args[0]).endsWith('/packages')) throw new Error('ordinary lookup enumerated manifests');
      return nativeReadDirectory(...args);
    };
    try {
      assert.deepEqual(readPages(new ArchiveStore(root)), expected);
      assert.equal(store.ownsBlob('tenant-a', blob.sha256), true);
      assert.equal(store.ownsBlob('tenant-b', blob.sha256), false);
    } finally { fs.readdirSync = nativeReadDirectory; }
    fs.rmSync(path.join(root, 'tenants', 'tenant-a', 'index.sqlite'));
    assert.deepEqual(readPages(new ArchiveStore(root)), expected);
    assert.equal(store.readBlob('tenant-a', blob.sha256).toString(), 'shared retained content');
  } finally { value.cleanup(); }
});

test('History upload collection removes abandoned v2 bytes while preserving committed, live and unclassified legacy content', () => {
  const value = fixture(); let now = Date.parse('2026-11-24T12:00:00Z');
  try {
    const root = path.join(value.root, 'owned-uploads');
    const store = new ArchiveStore(root, () => now);
    const expired = { uploadId: 'abandoned', clientId: 'app' };
    const live = { uploadId: 'live', clientId: 'app' };
    store.beginUpload('tenant-a', expired);
    const shared = store.putBlob('tenant-a', Buffer.from('permanent shared'), undefined, expired);
    const abandoned = store.putBlob('tenant-a', Buffer.from('abandoned'), undefined, expired);
    const manifest = { schema: 'isy.archive.package/v1', package_id: 'permanent', tenant_id: 'tenant-a',
      entity_id: 'document', generation: 0, predecessor_root: null, metadata: {}, objects: [{ name: 'input', ...shared }] };
    const receipt = store.commitPackage(manifest, expired);
    const legacy = store.putBlob('tenant-a', Buffer.from('unclassified legacy'));
    const staging = path.join(root, 'tenants', 'tenant-a', 'staging', expired.uploadId);
    fs.writeFileSync(path.join(staging, '.interrupted.incoming'), 'interrupted upload');
    now += 14 * 60 * 1000;
    store.beginUpload('tenant-a', live);
    const pending = store.putBlob('tenant-a', Buffer.from('live upload'), undefined, live);
    now += 2 * 60 * 1000;
    // Index loss must not erase temporary ownership.
    fs.rmSync(path.join(root, 'tenants', 'tenant-a', 'index.sqlite'));
    const replacement = new ArchiveStore(root, () => now);
    const collected = replacement.collectAbandonedUploads('tenant-a');
    assert.equal(collected.removed_blobs, 1);
    assert.throws(() => replacement.readBlob('tenant-a', abandoned.sha256), { code: 'ARCHIVE_CONTENT_UNAVAILABLE' });
    assert.equal(fs.existsSync(staging), false);
    assert.equal(replacement.readBlob('tenant-a', pending.sha256).toString(), 'live upload');
    assert.equal(replacement.readBlob('tenant-a', legacy.sha256).toString(), 'unclassified legacy');
    assert.deepEqual(replacement.commitPackage(manifest, expired), receipt);
    assert.throws(() => replacement.beginUpload('tenant-a', { ...live, clientId: 'other-app' }), { code: 'ARCHIVE_UPLOAD_NOT_ACTIVE' });
    assert.equal(replacement.summary().bytes, shared.bytes);
    const usage = replacement.storageUsage('tenant-a');
    assert.equal(usage.committed_bytes, shared.bytes);
    assert.equal(usage.uncommitted_bytes, pending.bytes + legacy.bytes);
    assert.equal(usage.staging_bytes, 0);
  } finally { value.cleanup(); }
});

test('ARCH-05 pinned capture remains complete while another generation is committed', async () => {
  const { pinArchive, materializeArchiveCapture, verifyArchiveCapture } = await import('../../dist/archive/capture.js');
  const value = fixture();
  try {
    const store = new ArchiveStore(path.join(value.root, 'permanent'));
    const bytes = Buffer.from('revision zero'); const blob = store.putBlob('tenant-a', bytes);
    const first = { schema: 'isy.archive.package/v1', tenant_id: 'tenant-a', entity_id: 'document',
      package_id: 'revision-00', generation: 0, predecessor_root: null, metadata: { reason: 'First release' },
      objects: [{ name: 'input', sha256: blob.sha256, bytes: blob.bytes }] };
    const receipt = store.commitPackage(first);
    const pin = pinArchive(store);
    const destination = path.join(value.root, 'capture');
    const copying = materializeArchiveCapture(store, pin, destination);
    store.commitPackage({ ...first, package_id: 'revision-01', generation: 1, predecessor_root: receipt.root,
      metadata: { reason: 'Updated release' } });
    await copying;
    assert.equal(verifyArchiveCapture(destination).root, pin.root);
    const restored = new ArchiveStore(destination);
    assert.deepEqual(restored.listPackages('tenant-a').map(item => item.manifest.package_id), ['revision-00']);
    assert.equal(restored.readBlob('tenant-a', blob.sha256).toString(), 'revision zero');
    assert.equal(store.listPackages('tenant-a').length, 2);
    assert.notEqual(pinArchive(store).root, pin.root);
  } finally { value.cleanup(); }
});
