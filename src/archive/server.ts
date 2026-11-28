import fs from 'node:fs';
import path from 'node:path';
import type { ArchiveRecoveryManager, RecoverySelector } from './recoveryManager.js';
import crypto from 'node:crypto';
import http from 'node:http';
import { readSecret } from '../config/load.js';
import type { EnabledArchiveConfig } from '../domain/jobTypes.js';
import { BackupError } from '../domain/errors.js';
import type { EvidenceStore } from '../evidence/store.js';
import { startControlServer } from '../control/server.js';
import { ArchiveStore } from './store.js';
import type { UploadOwner } from './uploadOwnership.js';
import type { ArchiveProtection } from './protection.js';

export interface ArchiveApiEvent {
  event_id: string; observed_at: string; client_id: string | null; tenant_id: string | null;
  recovery_id?: string; operation: string; result: 'PASS' | 'FAIL'; code: string; package_id: string | null;
}

async function body(request: http.IncomingMessage, maximum: number): Promise<Buffer> {
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of request) {
    const value = Buffer.from(chunk); size += value.length;
    if (size > maximum) throw new BackupError('ARCHIVE_REQUEST_TOO_LARGE', 6, 'archive request exceeds its bound', 'archive');
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function startArchiveServer(options: {
  archive: Pick<EnabledArchiveConfig,'socket'|'clients'>; store: ArchiveStore; evidenceStore: EvidenceStore;
  purgeOnly?:boolean;
  onEvent: (event: ArchiveApiEvent) => void; recovery?: ArchiveRecoveryManager;
  protection?: (tenantId:string,request:unknown)=>Promise<ArchiveProtection>;
  purgeProtection?: (clientId:string,tenantId:string,operationId:string|null,request:unknown)=>Promise<unknown>;
}) {
  const { archive, store } = options;
  const clients = archive.clients.map(client => ({ ...client,
    digest: crypto.createHash('sha256').update(readSecret(client.token_file)).digest() }));
  const handler: http.RequestListener = async (request, response) => {
    const event: ArchiveApiEvent = { event_id: crypto.randomUUID(), observed_at: new Date().toISOString(), client_id: null,
      tenant_id: null, operation: 'unknown', result: 'FAIL', code: 'ARCHIVE_REQUEST_INVALID', package_id: null };
    let audited = false;
    const send = (status: number, value: unknown, binary = false): void => {
      if (!audited) {
        audited = true;
        try { options.onEvent(event); }
        catch { response.writeHead(503, { 'content-type': 'application/json' }); response.end(JSON.stringify({ code: 'ARCHIVE_AUDIT_UNAVAILABLE' })); return; }
      }
      response.writeHead(status, { 'content-type': binary ? 'application/octet-stream' : 'application/json',
        'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      response.end(binary ? value : JSON.stringify(value));
    };
    try {
      const token = /^Bearer (.+)$/u.exec(String(request.headers.authorization ?? ''))?.[1];
      const hash = crypto.createHash('sha256').update(token ?? '').digest();
      const client = token ? clients.find(candidate => crypto.timingSafeEqual(candidate.digest, hash)) : undefined;
      if (!client) { request.resume(); event.code = 'ARCHIVE_AUTH_REQUIRED'; send(401, { code: event.code }); return; }
      event.client_id = client.id;
      const url = new URL(request.url ?? '', 'http://local.invalid');
      const route = /^\/v1\/tenants\/([A-Za-z0-9][A-Za-z0-9._-]{0,127})\/(blobs(?:\/([a-f0-9]{64}))?|packages(?:\/([A-Za-z0-9][A-Za-z0-9._-]{0,127}))?)$/u.exec(url.pathname);
      const recoveryRoute=/^\/v1\/tenants\/([A-Za-z0-9][A-Za-z0-9._-]{0,127})\/recoveries(?:\/([a-f0-9-]{36})(?:\/(packages|blobs)\/([A-Za-z0-9][A-Za-z0-9._-]{0,127}))?)?$/u.exec(url.pathname);
      const protectionRoute=/^\/v1\/tenants\/([A-Za-z0-9][A-Za-z0-9._-]{0,127})\/protection$/u.exec(url.pathname);
      const uploadRoute=/^\/v1\/tenants\/([A-Za-z0-9][A-Za-z0-9._-]{0,127})\/uploads\/([A-Za-z0-9][A-Za-z0-9._-]{0,127})$/u.exec(url.pathname);
      const purgeRoute=/^\/v1\/tenants\/([A-Za-z0-9][A-Za-z0-9._-]{0,127})\/purge-protections(?:\/([A-Za-z0-9][A-Za-z0-9._-]{0,127})\/(complete|cancel))?$/u.exec(url.pathname);
      if(options.purgeOnly&&!purgeRoute){request.resume();event.code='ARCHIVE_DISABLED';send(404,{code:event.code});return;}
      if (!route && !recoveryRoute && !protectionRoute && !uploadRoute && !purgeRoute) { request.resume(); event.code = 'ARCHIVE_ROUTE_NOT_FOUND'; send(404, { code: event.code }); return; }
      const tenant = (route?.[1]??recoveryRoute?.[1]??protectionRoute?.[1]??uploadRoute?.[1]??purgeRoute?.[1])!; event.tenant_id = tenant; event.package_id = route?.[4] ?? null;
      if (!client.tenants.includes(tenant)) { request.resume(); event.code = 'ARCHIVE_TENANT_FORBIDDEN'; send(403, { code: event.code }); return; }
      if(purgeRoute){
        event.operation='purge-protection';
        if(request.method!=='POST'||[...url.searchParams].length||!options.purgeProtection)
          throw new BackupError('PURGE_PROTECTION_UNAVAILABLE',6,'purge protection requires its configured POST capability','retention');
        const input=JSON.parse((await body(request,8192)).toString('utf8'));
        if(purgeRoute[3]&&input?.schema!==(purgeRoute[3]==='cancel'?'isy.backup.purge-cancel/v1':'isy.backup.purge-completion/v1'))
          throw new BackupError('PURGE_PROTECTION_REQUEST_INVALID',6,'purge operation route and request disagree','retention');
        const result=await options.purgeProtection(client.id,tenant,purgeRoute[2]??null,input);
        event.result='PASS';event.code='PURGE_PROTECTION_PASS';send(200,result);return;
      }
      if(uploadRoute){
        event.operation='upload-renew'; request.resume();
        if(request.method!=='POST'||[...url.searchParams].length||Number(request.headers['content-length']??0)!==0||request.headers['transfer-encoding'])
          throw new BackupError('ARCHIVE_QUERY_INVALID',6,'upload renewal requires an empty POST','archive');
        const result=store.beginUpload(tenant,{uploadId:uploadRoute[2]!,clientId:client.id});
        event.result='PASS';event.code='ARCHIVE_UPLOAD_ACTIVE';send(200,result);return;
      }
      const uploadHeader=request.headers['x-archive-upload-id'];
      let uploadOwner:UploadOwner|undefined;
      if(uploadHeader!==undefined){
        if(typeof uploadHeader!=='string'||!/^[-A-Za-z0-9._]{1,128}$/u.test(uploadHeader))
          throw new BackupError('ARCHIVE_UPLOAD_NOT_ACTIVE',6,'upload identity is invalid','archive');
        uploadOwner={uploadId:uploadHeader,clientId:client.id};
      }
      if(protectionRoute){
        event.operation='protection';
        if(request.method!=='POST'||[...url.searchParams].length)throw new BackupError('ARCHIVE_PROTECTION_REQUEST_INVALID',6,'protection requires an exact POST request','archive');
        if(!options.protection)throw new BackupError('ARCHIVE_PROTECTION_UNAVAILABLE',6,'archive protection query is not configured','archive');
        const result=await options.protection(tenant,JSON.parse((await body(request,512*1024)).toString('utf8')));
        event.result='PASS';event.code='ARCHIVE_PROTECTION_PASS';send(200,result);return;
      }
      if(recoveryRoute){
        const recovery=options.recovery;event.operation='recovery-status';
        if(!recovery)throw new BackupError('ARCHIVE_RECOVERY_DISABLED',6,'archive recovery is not configured','archive');
        if([...url.searchParams].length)throw new BackupError('ARCHIVE_QUERY_INVALID',6,'query is not supported','archive');
        let result:unknown;let binary=false;
        if(request.method==='POST'&&!recoveryRoute[2]){
          event.operation='recovery-request';const input=JSON.parse((await body(request,8192)).toString('utf8')) as RecoverySelector&{schema?:string};
          if(input.schema!=='isy.archive.recovery-request/v1')throw new BackupError('ARCHIVE_RECOVERY_REQUEST_INVALID',6,'recovery request schema is invalid','archive');
          const {schema:_,...selector}=input;result=recovery.request(tenant,client.id,selector);
        }else if(request.method==='GET'&&recoveryRoute[2]&&!recoveryRoute[3])result=recovery.status(tenant,client.id,recoveryRoute[2]);
        else if(request.method==='GET'&&recoveryRoute[2]&&recoveryRoute[3]){
          const recovered=recovery.result(tenant,client.id,recoveryRoute[2]);
          if(recoveryRoute[3]==='packages')result=recovered.readPackage(tenant,recoveryRoute[4]!);
          else{
            const hash=recoveryRoute[4]!;
            if(!recovered.ownsBlob(tenant,hash))throw new BackupError('ARCHIVE_CONTENT_UNAVAILABLE',6,'content has no committed package owner','archive');
            result=recovered.readBlob(tenant,hash);binary=true;
          }
        }else throw new BackupError('ARCHIVE_ROUTE_NOT_FOUND',6,'archive route is unavailable','archive');
        event.result='PASS';event.code='ARCHIVE_RECOVERY_REQUEST_PASS';send(200,result,binary);return;
      }
      if(!route)return;
      const recovered=options.recovery?.ready(tenant,client.id)??null;
      const list = route[2] === 'packages' && request.method === 'GET';
      if (!list && [...url.searchParams].length) throw new BackupError('ARCHIVE_QUERY_INVALID', 6, 'query is not supported', 'archive');
      if (route[3] && request.method === 'PUT') {
        event.operation = 'upload';
        const uploaded = store.putBlob(tenant, await body(request, 32 * 1024 * 1024), route[3],uploadOwner);
        event.result = 'PASS'; event.code = 'ARCHIVE_UPLOAD_PASS'; send(200, uploaded); return;
      }
      if (route[2] === 'packages' && request.method === 'POST') {
        event.operation = 'commit';
        const value = JSON.parse((await body(request, 1024 * 1024)).toString('utf8')) as { tenant_id?: string; package_id?: string };
        if (value.tenant_id !== tenant) throw new BackupError('ARCHIVE_TENANT_FORBIDDEN', 6, 'package tenant does not match', 'archive');
        const receipt = store.commitPackage(value,uploadOwner); event.package_id = receipt.package_id;
        event.result = 'PASS'; event.code = 'ARCHIVE_COMMIT_PASS'; send(200, receipt); return;
      }
      if (list) {
        event.operation = 'list';
        if ([...url.searchParams.keys()].some(key => !['entity_id', 'after', 'limit'].includes(key))) throw new BackupError('ARCHIVE_QUERY_INVALID', 6, 'query is invalid', 'archive');
        const limit = Number(url.searchParams.get('limit') ?? 100);
        if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new BackupError('ARCHIVE_QUERY_INVALID', 6, 'limit is invalid', 'archive');
        if(options.recovery&&!recovered&&!fs.existsSync(path.join(store.root,'tenants',tenant,'packages')))throw new BackupError('ARCHIVE_CATALOG_UNAVAILABLE',6,'archive catalog is unavailable','archive');
        const entity=url.searchParams.get('entity_id')??undefined;
        const after = url.searchParams.get('after');
        let position = null;
        if (after !== null) {
          let selected;
          try { selected=store.readPackage(tenant,after,false); }
          catch(error) {
            if(!(error instanceof BackupError)||error.code!=='ARCHIVE_PACKAGE_UNAVAILABLE')throw error;
            if(recovered) {
              try { selected=recovered.readPackage(tenant,after,false); }
              catch(recoveryError) { if(!(recoveryError instanceof BackupError)||recoveryError.code!=='ARCHIVE_PACKAGE_UNAVAILABLE')throw recoveryError; }
            }
            if(!selected)throw new BackupError('ARCHIVE_QUERY_INVALID',6,'cursor is invalid','archive');
          }
          if(entity!==undefined&&selected.manifest.entity_id!==entity)throw new BackupError('ARCHIVE_QUERY_INVALID',6,'cursor does not belong to this entity','archive');
          position={generation:selected.manifest.generation,packageId:selected.manifest.package_id};
        }
        const primary=store.packagePage(tenant,{...(entity===undefined?{}:{entityId:entity}),after:position,limit});
        const recoveryPage=recovered?.packagePage(tenant,{...(entity===undefined?{}:{entityId:entity}),after:position,limit});
        const combined=new Map(primary.packages.map(item=>[item.manifest.package_id,item]));
        for(const item of recoveryPage?.packages??[]){const previous=combined.get(item.manifest.package_id);
          if(previous&&previous.receipt.root!==item.receipt.root)throw new BackupError('ARCHIVE_INTEGRITY_FAILED',6,'immutable package identity conflicts','archive');
          if(!previous)combined.set(item.manifest.package_id,item);
        }
        const all=[...combined.values()].sort((a,b)=>a.manifest.generation-b.manifest.generation||
          (a.manifest.package_id<b.manifest.package_id?-1:a.manifest.package_id>b.manifest.package_id?1:0));
        const packages = all.slice(0, limit);
        event.result = 'PASS'; event.code = 'ARCHIVE_LIST_PASS';
        send(200, { schema: 'isy.archive.package-page/v1', packages,
          next: all.length>limit||primary.next!==null||(recoveryPage&&recoveryPage.next!==null) ? packages.at(-1)!.manifest.package_id : null }); return;
      }
      if (route[4] && request.method === 'GET') {
        event.operation = 'read-package';
        let value;
        try{value=store.readPackage(tenant,route[4]);}
        catch(error){if(!recovered||!(error instanceof BackupError)||!['ARCHIVE_PACKAGE_UNAVAILABLE','ARCHIVE_CONTENT_UNAVAILABLE'].includes(error.code))throw error;value=recovered.readPackage(tenant,route[4]);}
        event.result = 'PASS'; event.code = 'ARCHIVE_READ_PASS'; send(200, value); return;
      }
      if (route[3] && request.method === 'GET') {
        event.operation = 'read-blob';
        if (!store.ownsBlob(tenant,route[3])&&!recovered?.ownsBlob(tenant,route[3])) {
          throw new BackupError('ARCHIVE_CONTENT_UNAVAILABLE', 6, 'content has no committed package owner', 'archive');
        }
        let value;
        try{value=store.readBlob(tenant,route[3]);}
        catch(error){if(!recovered||!(error instanceof BackupError)||error.code!=='ARCHIVE_CONTENT_UNAVAILABLE')throw error;value=recovered.readBlob(tenant,route[3]);}
        event.result = 'PASS'; event.code = 'ARCHIVE_READ_PASS'; send(200, value, true); return;
      }
      request.resume(); event.code = 'ARCHIVE_ROUTE_NOT_FOUND'; send(404, { code: event.code });
    } catch (error) {
      event.code = error instanceof BackupError ? error.code : error instanceof SyntaxError ? 'ARCHIVE_REQUEST_INVALID' : 'ARCHIVE_OPERATION_FAILED';
      const status = event.code === 'ARCHIVE_TENANT_FORBIDDEN' ? 403
        : event.code === 'ARCHIVE_RECOVERY_NOT_FOUND' ? 404 : event.code === 'ARCHIVE_RECOVERY_EXPIRED' ? 410
        : event.code === 'ARCHIVE_OPERATION_FAILED' ? 503 : event.code.endsWith('_UNAVAILABLE') ? 404 : event.code === 'ARCHIVE_INTEGRITY_FAILED' ? 409 : 400;
      send(status, { schema: 'isy.archive.error/v1', code: event.code, correlation_id: event.event_id });
    }
  };
  return startControlServer({ socketPath: archive.socket, ownerUid: process.getuid!(), groupGid: process.getgid!(), mode: '0660',
    maximumReceiptPageSize: 100, evidenceStore: options.evidenceStore, requestHandler: handler });
}
