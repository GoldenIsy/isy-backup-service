import http from 'node:http';
import path from 'node:path';
import type { LoadedServiceConfig } from '../domain/jobTypes.js';
import { EvidenceStore } from '../evidence/store.js';
import { CommandAdmissionError, type ControlCommandService } from './commands.js';

export function jobsHandler(loaded: LoadedServiceConfig, overview: () => unknown, commands: ControlCommandService): http.RequestListener {
  return async (request, response) => {
    const send = (status: number, value: unknown): void => {
      response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      response.end(JSON.stringify(value));
    };
    const error = (status: number, code: string): void => send(status, { schema: 'isy.backup.control-error/v2', code });
    try {
      const url = new URL(request.url ?? '', 'http://local.invalid');
      const history = /^\/v2\/jobs\/(production-data|revision-archive)\/receipts$/u.exec(url.pathname);
      if ([...url.searchParams].length && !history) { error(400, 'QUERY_FORBIDDEN'); return; }
      if (request.method === 'GET' && (request.headers['transfer-encoding'] || Number(request.headers['content-length'] ?? 0) !== 0)) {
        request.resume(); error(400, 'BODY_FORBIDDEN'); return;
      }
      if (request.method === 'GET' && ['/v2/status', '/v2/observations/current'].includes(url.pathname)) {
        if (request.headers['transfer-encoding'] || Number(request.headers['content-length'] ?? 0) !== 0) { request.resume(); error(400, 'BODY_FORBIDDEN'); return; }
        send(200, overview()); return;
      }
      if (request.method === 'GET' && history) {
        if (loaded.config.schema !== 'isy.backup.config/v2' || !loaded.config.jobs.some(job => job.id === history[1])) { error(404, 'JOB_NOT_CONFIGURED'); return; }
        if ([...url.searchParams.keys()].some(key => !['after', 'limit'].includes(key)) || url.searchParams.getAll('after').length > 1 || url.searchParams.getAll('limit').length > 1) {
          error(400, 'QUERY_INVALID'); return;
        }
        const maximum = loaded.config.control?.max_receipt_page_size ?? 25;
        const limit = Number(url.searchParams.get('limit') ?? maximum);
        const after = url.searchParams.get('after');
        if (!Number.isInteger(limit) || limit < 1 || limit > maximum || (after !== null && !/^[A-Za-z0-9_-]{1,256}$/u.test(after))) {
          error(400, 'QUERY_INVALID'); return;
        }
        const store = new EvidenceStore(path.join(loaded.config.state_directory, history[1]!));
        send(200, { ...store.listReceipts(after, limit), schema: 'isy.backup.job-receipt-page/v2', job_id: history[1] }); return;
      }
      const action = /^\/v2\/commands\/(backup|repository-check|read-data-check|restore-test|cancel)$/u.exec(url.pathname)?.[1];
      if (!action || request.method !== 'POST') { request.resume(); error(404, 'ROUTE_NOT_FOUND'); return; }
      if (String(request.headers['content-type']).split(';')[0]?.trim() !== 'application/json') { request.resume(); error(415, 'CONTENT_TYPE_REQUIRED'); return; }
      const chunks: Buffer[] = []; let size = 0;
      for await (const chunk of request) {
        const bytes = Buffer.from(chunk); size += bytes.length;
        if (size > 32768) { error(413, 'BODY_TOO_LARGE'); return; }
        chunks.push(bytes);
      }
      const value = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { action?: string; job_id?: string };
      if (value.action !== action) { error(409, 'COMMAND_ROUTE_MISMATCH'); return; }
      const result = await commands.submit(value);
      send(200, { ...result, schema: 'isy.backup.command-result/v2', job_id: value.job_id });
    } catch (cause) { error(409, cause instanceof CommandAdmissionError ? cause.code : 'COMMAND_INVALID'); }
  };
}
