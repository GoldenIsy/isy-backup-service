import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fixture, writeConfig } from '../helpers/fixture.mjs';
import { captureVaultwarden, validateVaultwarden } from '../../dist/adapters/sources/vaultwarden.js';
import { loadConfig } from '../../dist/config/load.js';
import { validateRestoreOutput } from '../../dist/operations/restore.js';

function vault(f) {
  const db = new DatabaseSync(path.join(f.source, 'db.sqlite3'));
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE users(uuid TEXT); INSERT INTO users VALUES('test-user');
    CREATE TABLE ciphers(uuid TEXT); INSERT INTO ciphers VALUES('test-cipher');
    CREATE TABLE attachments(id TEXT, cipher_uuid TEXT, file_size INTEGER);
    INSERT INTO attachments VALUES('test-attachment','test-cipher',4);
    CREATE TABLE sends(uuid TEXT, atype INTEGER, data TEXT);`);
  fs.mkdirSync(path.join(f.source, 'attachments/test-cipher'), {recursive:true});
  fs.writeFileSync(path.join(f.source, 'attachments/test-cipher/test-attachment'), 'data');
  fs.writeFileSync(path.join(f.source, 'config.json'), '{"test":true}');
  return db;
}

test('Vaultwarden captures a live WAL database and attachments without changing its source', async () => {
  const f=fixture(); const db=vault(f);
  try {
    fs.mkdirSync(path.join(f.source,'icon_cache')); fs.writeFileSync(path.join(f.source,'icon_cache/cache'),'disposable');
    const destination=path.join(f.root,'capture'); fs.mkdirSync(destination);
    const receipt=await captureVaultwarden({id:'vault',type:'vaultwarden',required:true,root:f.source},destination);
    assert.equal(receipt.result,'PASS');
    assert.equal(receipt.type,'vaultwarden');
    const files=path.join(destination,'files');
    assert.equal(fs.readFileSync(path.join(files,'attachments/test-cipher/test-attachment'),'utf8'),'data');
    assert.equal(fs.existsSync(path.join(files,'db.sqlite3-wal')),false);
    assert.equal(fs.existsSync(path.join(files,'icon_cache')),false);
    validateVaultwarden(files);
    db.exec("INSERT INTO users VALUES('still-writable')");
    const restored=new DatabaseSync(path.join(files,'db.sqlite3'),{readOnly:true});
    assert.equal(restored.prepare('SELECT count(*) AS n FROM users').get().n,1); restored.close();
  } finally { db.close(); f.cleanup(); }
});

test('Vaultwarden rejects missing attachments, malformed sends, empty users and symlinks', async () => {
  for(const defect of ['attachment','send','empty','symlink']) {
    const f=fixture();const db=vault(f);
    try {
      if(defect==='attachment')fs.unlinkSync(path.join(f.source,'attachments/test-cipher/test-attachment'));
      if(defect==='send')db.exec(`INSERT INTO sends VALUES('file-send',1,'{}')`);
      if(defect==='empty')db.exec('DELETE FROM users');
      if(defect==='symlink')fs.symlinkSync('/etc/passwd',path.join(f.source,'escaped'));
      const destination=path.join(f.root,'capture');fs.mkdirSync(destination);
      await assert.rejects(captureVaultwarden({id:'vault',type:'vaultwarden',required:true,root:f.source},destination));
    }finally{db.close();f.cleanup();}
  }
});

test('Vaultwarden config and restores reject overlap with live source', () => {
  const f=fixture();const db=vault(f);db.close();
  try {
    const sources=[{id:'vault',type:'vaultwarden',required:true,root:f.source}];
    const loaded=loadConfig(writeConfig(f,{sources}));
    assert.throws(()=>validateRestoreOutput(loaded.config,path.join(f.source,'restore')),/overlaps/);
    assert.throws(()=>loadConfig(writeConfig(f,{sources,state_directory:path.join(f.source,'state')})),/overlap/);
  } finally {f.cleanup();}
});

test('capture retries concurrent commits and returns a consistent quiet-window snapshot', async () => {
  const f=fixture();const db=vault(f);let timer;
  try {
    db.exec('CREATE TABLE busy(value INTEGER); INSERT INTO busy VALUES(0); CREATE TABLE bulk(value BLOB);');
    const insert=db.prepare('INSERT INTO bulk VALUES(zeroblob(4096))');
    db.exec('BEGIN');for(let i=0;i<2048;i++)insert.run();db.exec('COMMIT');
    timer=setInterval(()=>db.exec('UPDATE busy SET value=value+1'),1);
    const destination=path.join(f.root,'capture');fs.mkdirSync(destination);
    const stop=setTimeout(()=>clearInterval(timer),150);
    try {
      const result=await captureVaultwarden({id:'vault',type:'vaultwarden',required:true,root:f.source},destination);
      assert.equal(result.result,'PASS');
      const restored=new DatabaseSync(path.join(destination,'files/db.sqlite3'),{readOnly:true});
      try { assert.equal(restored.prepare('SELECT value FROM busy').get().value,db.prepare('SELECT value FROM busy').get().value); } finally {restored.close();}
    } finally {clearTimeout(stop);}
  } finally {clearInterval(timer);db.close();f.cleanup();}
});
