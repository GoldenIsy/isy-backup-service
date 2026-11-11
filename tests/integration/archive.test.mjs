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
