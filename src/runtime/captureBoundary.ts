import crypto from 'node:crypto';
import http from 'node:http';
import { readSecret } from '../config/load.js';
import { BackupError } from '../domain/errors.js';
import type { QuiescedCaptureConfig } from '../domain/jobTypes.js';

export interface ArchiveRequirements { schema: 'isy.archive.requirements/v1'; roots: Array<{ tenant_id: string; root: string }> }

export interface CaptureBoundary {
  enter(): Promise<void>;
  release(): Promise<void>;
  evidence(): { strategy: 'quiesced'; state: 'RESUMED'; capture_id: string; archive_requirements?: ArchiveRequirements };
}

/** The application owns write suspension and its lease. Upload never holds it. */
export function createCaptureBoundary(config: QuiescedCaptureConfig): CaptureBoundary {
  const captureId=crypto.randomUUID();
  const token=readSecret(config.token_file);
  let released=false;
  let requirements: ArchiveRequirements | undefined;
  const request=async(route:string,state:'PAUSED'|'RESUMED'|'REFERENCES'):Promise<void>=>{
    const code=state==='PAUSED'?'CAPTURE_PAUSE_FAILED':state==='REFERENCES'?'CAPTURE_REFERENCES_FAILED':'CAPTURE_RESUME_FAILED';
    await new Promise<void>((resolve,reject)=>{
      const fail=()=>reject(new BackupError(code,4,'Application capture boundary was not confirmed.','capture'));
      const req=http.request({socketPath:config.socket,path:route,method:'POST',
        headers:{authorization:`Bearer ${token}`,'content-type':'application/json'}},res=>{
        const chunks:Buffer[]=[];let size=0;
        res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>(state==='REFERENCES'?64*1024*1024:8192)){res.destroy();fail();}else chunks.push(chunk);});
        res.on('error',fail);
        res.on('end',()=>{
          try {
            const body=JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string,unknown>;
            if(state==='REFERENCES'){
              if(res.statusCode!==200||Object.keys(body).length!==3||body.schema!=='isy.archive.requirements/v1'
                ||body.capture_id!==captureId||!Array.isArray(body.roots)) {fail();return;}
              const roots=body.roots as Array<Record<string,unknown>>;
              if(roots.some(item=>!item||Object.keys(item).length!==2||typeof item.tenant_id!=='string'
                ||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u.test(item.tenant_id)||typeof item.root!=='string'||!/^[a-f0-9]{64}$/u.test(item.root))){fail();return;}
              requirements={schema:'isy.archive.requirements/v1',roots:roots as ArchiveRequirements['roots']};resolve();return;
            }
            if(res.statusCode!==200||Object.keys(body).length!==3||body.schema!=='isy.backup.capture/v1'
              ||body.capture_id!==captureId||body.state!==state){fail();return;}
            resolve();
          }catch{fail();}
        });
      });
      req.setTimeout(10000,()=>req.destroy());req.on('error',fail);
      req.end(JSON.stringify({schema:'isy.backup.capture/v1',capture_id:captureId,lease_seconds:config.max_pause_seconds}));
    });
  };
  return {
    async enter(){await request('/v1/captures','PAUSED');if(config.archive_references)await request('/v1/captures/archive-references','REFERENCES');},
    // Attempt release even if the enter response was lost after writes paused.
    async release(){await request('/v1/captures/resume','RESUMED');released=true;},
    evidence(){
      if(!released)throw new BackupError('CAPTURE_RESUME_FAILED',4,'Application writes have not resumed.','capture');
      return {strategy:'quiesced',state:'RESUMED',capture_id:captureId,...(requirements?{archive_requirements:requirements}:{})};
    }
  };
}
