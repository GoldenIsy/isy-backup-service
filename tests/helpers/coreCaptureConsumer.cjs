'use strict';
// Disposable normal-operation fixture: real Core capture endpoint and object
// fence, real PostgreSQL and MinIO. No production connection is accepted here.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {Pool}=require('/app/node_modules/pg');
const {Client}=require('/app/node_modules/minio');
const {startBackupCaptureServer}=require('/app/src/services/backupCaptureService');
const {createTenantObjectFencedMinioClient}=require('/app/src/installationAgent/tenantMobilityObjectFence');
const root=process.env.CAPTURE_FIXTURE_ROOT;
const pool=new Pool({host:process.env.CAPTURE_PG_HOST,user:'postgres',database:'postgres',password:'synthetic-only'});
const raw=new Client({endPoint:process.env.CAPTURE_MINIO_HOST,port:9000,useSSL:false,accessKey:'synthetic',secretKey:'synthetic-only'});
const bucket='capture-files';const key='tenant/11111111-1111-4111-8111-111111111111/current.txt';
const hash=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const write=async file=>{const bytes=Buffer.from(file);await files.putObject(bucket,key,bytes);return hash(bytes);};
const files=createTenantObjectFencedMinioClient({pool,minioClient:raw});
let stop;
(async()=>{
  for(let n=0;;n++){
    try{await pool.query('SELECT 1');await raw.listBuckets();break;}
    catch(error){if(n===100)throw error;await new Promise(r=>setTimeout(r,100));}
  }
  await raw.makeBucket(bucket);
  const digest=await write('version-one');
  await pool.query('CREATE TABLE public.current_document(id integer PRIMARY KEY,file_key text,content_sha256 text,version integer)');
  await pool.query('INSERT INTO public.current_document VALUES(1,$1,$2,1)',[key,digest]);
  stop=await startBackupCaptureServer({pool,socket:path.join(root,'capture.sock'),token:'synthetic-capture-token'});
  const timer=setInterval(async()=>{
    if(!fs.existsSync(path.join(root,'start-write')))return;
    clearInterval(timer);
    try{
      const bytes=Buffer.from('version-two');let sqlDone=false,fileDone=false;
      const sql=pool.query('UPDATE public.current_document SET version=2,content_sha256=$1 WHERE id=1',[hash(bytes)]).then(()=>{sqlDone=true;});
      const file=files.putObject(bucket,key,bytes).then(()=>{fileDone=true;});
      await new Promise(r=>setTimeout(r,50));
      assert.equal(sqlDone,false,'SQL write must wait during capture');assert.equal(fileDone,false,'file write must wait during capture');
      fs.writeFileSync(path.join(root,'writes-blocked'),'PASS');
      await Promise.all([sql,file]);fs.writeFileSync(path.join(root,'writes-resumed'),'PASS');
    }catch(error){console.error(error);process.exitCode=1;await stop();await pool.end();}
  },20);
  process.once('SIGTERM',async()=>{clearInterval(timer);await stop();await pool.end();});
  fs.writeFileSync(path.join(root,'consumer-ready'),'ready');
})().catch(async error=>{console.error(error);process.exitCode=1;if(stop)await stop();await pool.end();});
