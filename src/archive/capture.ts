import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { canonicalJson } from '../config/load.js';
import { BackupError } from '../domain/errors.js';
import { sha256 } from '../domain/identity.js';
import { ensurePrivateDirectory, writeJsonAtomic } from '../runtime/atomic.js';
import { ArchiveStore, type ArchiveManifest, type ArchiveReceipt } from './store.js';

export interface ArchivePin {
  schema: 'isy.archive.capture/v1'; capture_id: string; captured_at: string; root: string;
  packages: Array<{ tenant_id: string; package_id: string; root: string }>;
  audit_ids: string[];
}

/** The immutable manifest set is the watermark; new commits belong to the next pin. */
export function pinArchive(store: ArchiveStore): ArchivePin {
  const packages = fs.readdirSync(path.join(store.root, 'tenants'), { withFileTypes: true })
    .filter(entry => entry.isDirectory()).flatMap(tenant => store.listPackages(tenant.name)
      .map(item => ({ tenant_id: tenant.name, package_id: item.manifest.package_id, root: item.receipt.root })))
    .sort((a, b) => { const left = `${a.tenant_id}/${a.package_id}`; const right = `${b.tenant_id}/${b.package_id}`; return left < right ? -1 : left > right ? 1 : 0; });
  return { schema: 'isy.archive.capture/v1', capture_id: crypto.randomUUID(), captured_at: new Date().toISOString(),
    root: sha256(canonicalJson(packages)), packages,
    audit_ids: fs.existsSync(path.join(store.root, 'audit')) ? fs.readdirSync(path.join(store.root, 'audit')).filter(name => /^[a-f0-9-]+\.json$/u.test(name)).sort() : [] };
}

export async function materializeArchiveCapture(store: ArchiveStore, pin: ArchivePin, destination: string): Promise<void> {
  if (pin.root !== sha256(canonicalJson(pin.packages))) throw new BackupError('ARCHIVE_CAPTURE_INVALID', 6, 'archive pin is inconsistent', 'capture');
  if (!path.isAbsolute(destination) || fs.existsSync(destination)) throw new BackupError('ARCHIVE_CAPTURE_DESTINATION_INVALID', 6, 'archive capture requires a new private directory', 'capture');
  ensurePrivateDirectory(destination);
  ensurePrivateDirectory(path.join(destination, 'tenants'));
  for (const selected of pin.packages) {
    const item = store.readPackage(selected.tenant_id, selected.package_id, false);
    if (item.receipt.root !== selected.root) throw new BackupError('ARCHIVE_CAPTURE_INVALID', 6, 'archive pin no longer resolves', 'capture');
    const tenant = path.join(destination, 'tenants', selected.tenant_id);
    ensurePrivateDirectory(path.join(tenant, 'blobs')); ensurePrivateDirectory(path.join(tenant, 'packages'));
    for (const object of item.manifest.objects) {
      const file = path.join(tenant, 'blobs', object.sha256);
      if (!fs.existsSync(file)) await fsp.writeFile(file, store.readBlob(selected.tenant_id, object.sha256), { flag: 'wx', mode: 0o600 });
    }
    writeJsonAtomic(path.join(tenant, 'packages', selected.package_id + '.json'), item);
  }
  // Audit records are append-only; their filename set was frozen with the package pin.
  const audit = path.join(store.root, 'audit');
  for (const name of pin.audit_ids) {
    ensurePrivateDirectory(path.join(destination, 'audit'));
    await fsp.copyFile(path.join(audit, name), path.join(destination, 'audit', name), fs.constants.COPYFILE_EXCL);
  }
  writeJsonAtomic(path.join(destination, 'archive-capture.json'), pin);
  if (pinArchive(new ArchiveStore(destination)).root !== pin.root) throw new BackupError('ARCHIVE_CAPTURE_INVALID', 6, 'materialized archive pin differs', 'capture');
}

export function verifyArchiveCapture(root: string): ArchivePin {
  const pin = JSON.parse(fs.readFileSync(path.join(root, 'archive-capture.json'), 'utf8')) as ArchivePin;
  if (pin.schema !== 'isy.archive.capture/v1' || !Array.isArray(pin.packages) || pin.root !== sha256(canonicalJson(pin.packages))) {
    throw new BackupError('ARCHIVE_CAPTURE_INVALID', 6, 'restored archive capture is invalid', 'restore-test');
  }
  const store = new ArchiveStore(root);
  if (pinArchive(store).root !== pin.root) throw new BackupError('ARCHIVE_CAPTURE_INVALID', 6, 'restored archive manifest set differs', 'restore-test');
  for (const selected of pin.packages) {
    const item: { manifest: ArchiveManifest; receipt: ArchiveReceipt } = store.readPackage(selected.tenant_id, selected.package_id);
    if (item.receipt.root !== selected.root) throw new BackupError('ARCHIVE_CAPTURE_INVALID', 6, 'restored archive package root differs', 'restore-test');
  }
  return pin;
}

/** Minimal completeness witness in the existing private coverage receipt. */
export function requireArchivePackages(stateDirectory:string,packages:ArchivePin['packages']):void {
  const file=path.join(stateDirectory,'archive-coverage.json');
  const previous=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{schema:'isy.archive.coverage/v1',root:null,config_sha256:null,required_packages:[]};
  if(!Array.isArray(previous.required_packages))throw new BackupError('ARCHIVE_COVERAGE_WITNESS_REQUIRED',6,'archive coverage witness is required','capture');
  const required=new Map<string,ArchivePin['packages'][number]>();
  for(const item of [...previous.required_packages,...packages]){
    const key=item.tenant_id+'/'+item.package_id;const old=required.get(key);
    if(old&&old.root!==item.root)throw new BackupError('ARCHIVE_INTEGRITY_FAILED',6,'permanent package identity conflicts','capture');
    required.set(key,item);
  }
  writeJsonAtomic(file,{...previous,required_packages:[...required.values()]});
}

export function assertArchiveCaptureCoverage(stateDirectory:string,pin:ArchivePin):void {
  const file=path.join(stateDirectory,'archive-coverage.json');if(!fs.existsSync(file))return;
  const previous=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!Array.isArray(previous.required_packages))throw new BackupError('ARCHIVE_COVERAGE_WITNESS_REQUIRED',6,'archive coverage witness is required','capture');
  const current=new Map(pin.packages.map(item=>[item.tenant_id+'/'+item.package_id,item.root]));
  if(previous.required_packages.some((item:ArchivePin['packages'][number])=>current.get(item.tenant_id+'/'+item.package_id)!==item.root)){
    throw new BackupError('ARCHIVE_CAPTURE_INCOMPLETE',6,'primary archive is missing previously protected packages; repair requires explicit recovery','capture');
  }
}
