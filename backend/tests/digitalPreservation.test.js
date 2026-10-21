const {test,after}=require('node:test');
require('./helpers/approvedAdviserSession')(test);
const assert=require('node:assert/strict');
const {Readable}=require('node:stream');
const {createHash}=require('node:crypto');
const db=require('../src/db/database');
const model=require('../src/models/historicalImportModel');
const storage=require('../src/services/r2Service');
const service=require('../src/services/digitalPreservationService');
const express=require('express');
const jwt=require('jsonwebtoken');
after(()=>db.end());
const buffer=Buffer.from('%PDF-preservation-test');
const hash=createHash('sha256').update(buffer).digest('hex');
const row={id:4,manuscript_id:2,version_number:1,current_version:1,file_name:'test.pdf',file_url:'private-reference',title:'Test',source_type:'student_submission',manuscript_status:'approved',document_sha256:hash};
async function verifyWith(record,reader){
  const transaction=model.transaction,get=storage.getPdfObject;const writes=[];
  model.transaction=async(id,run)=>{assert.equal(id,1);return run({execute:async(sql,values)=>{
    if(sql.startsWith('SELECT'))return [[record]];writes.push({sql,values});return [{}];
  }});};storage.getPdfObject=reader;
  try{return {result:await service.verify(1,4),writes};}finally{model.transaction=transaction;storage.getPdfObject=get;}
}
test('verification streams actual bytes and compares existing checksum',async()=>{
  const {result,writes}=await verifyWith(row,async()=>({Body:Readable.from([buffer])}));
  assert.equal(result.status,'Verified');assert.equal(writes[0].values[3],hash);assert.equal(writes[0].values[4],buffer.length);
});
test('checksum mismatch, missing baseline and unavailable file are recorded honestly',async()=>{
  assert.equal((await verifyWith({...row,document_sha256:'0'.repeat(64)},async()=>({Body:Readable.from([buffer])}))).result.status,'Failed');
  assert.equal((await verifyWith({...row,document_sha256:null},async()=>({Body:Readable.from([buffer])}))).result.status,'Baseline recorded');
  assert.equal((await verifyWith(row,async()=>{throw new Error('unavailable');})).result.status,'Unavailable');
});
test('list hides storage references and checksums, preserves unknown sizes',async()=>{
  const original=model.transaction;
  model.transaction=async(id,run)=>run({execute:async(sql)=>sql.includes('FROM manuscript_versions')?[[row]]:[[]]});
  try{
    const data=await service.list(1);assert.equal(data.records[0].id,'4');assert.equal(data.records[0].integrity_status,'Not checked');
    for(const field of ['file_url','document_sha256','baseline_sha256','historical_hash'])assert.equal(field in data.records[0],false);
  }finally{model.transaction=original;}
});
test('archival requires current approved student record and verified bytes',async()=>{
  const original=model.transaction;let current={...row,check_status:'Verified'},updates=0;
  model.transaction=async(id,run)=>run({execute:async(sql)=>{
    if(sql.startsWith('SELECT'))return [[current]];
    if(sql.startsWith('UPDATE manuscripts'))updates++;return [{}];
  }});
  try{
    assert.deepEqual(await service.archive(1,4),{status:'archived'});assert.equal(updates,1);
    for(const change of [{check_status:'Failed'},{version_number:0},{source_type:'historical_import'},{manuscript_status:'draft'}]){
      current={...row,check_status:'Verified',...change};await assert.rejects(service.archive(1,4),{statusCode:409});
    }
    assert.equal(updates,1);
  }finally{model.transaction=original;}
});
test('PDF backup copies bytes, reads them back and writes a private manifest before completion',async()=>{
  const originals={connection:db.getConnection,get:storage.getPdfObject,put:storage.uploadObject,read:storage.getObjectByKey};
  const objects=new Map(),queries=[];
  db.getConnection=async()=>({execute:async(sql,values)=>{
    queries.push({sql,values});
    if(sql.includes('GET_LOCK'))return [[{acquired:1}]];
    if(sql.includes('FROM manuscript_versions'))return [[row]];
    if(sql.startsWith('SELECT id FROM users'))return [[{id:1}]];
    return [{}];
  },release:()=>{}});
  storage.getPdfObject=async()=>({Body:Readable.from([buffer])});
  storage.uploadObject=async(bytes,key)=>objects.set(key,bytes);
  storage.getObjectByKey=async key=>({Body:Readable.from([objects.get(key)])});
  try{
    const result=await service.backup(1);assert.match(result.id,/^[0-9a-f-]+$/);
    assert.equal(objects.size,2);
    const manifest=JSON.parse(objects.get(`preservation-backups/${result.id}/manifest.json`));
    assert.equal(manifest.files[0].sha256,hash);assert.equal(manifest.files[0].sizeBytes,buffer.length);
    assert.ok(queries.some(q=>q.sql.includes("status='Completed'")));
    storage.getPdfObject=async()=>{throw new Error('storage failure');};
    await assert.rejects(service.backup(1),{statusCode:502});
    assert.ok(queries.some(q=>q.sql.includes("status='Failed',completed_at=NOW(),error_message='Backup failed")));
  }finally{db.getConnection=originals.connection;storage.getPdfObject=originals.get;storage.uploadObject=originals.put;storage.getObjectByKey=originals.read;}
});
test('backup rejects inactive admins and concurrent jobs before storage writes',async()=>{
  const original=db.getConnection;let active=false;
  db.getConnection=async()=>({execute:async(sql)=>sql.includes('GET_LOCK')?[[{acquired:0}]]:[active?[{id:1}]:[]],release:()=>{}});
  try{
    await assert.rejects(service.backup(1),{statusCode:403});active=true;
    await assert.rejects(service.backup(1),{statusCode:409});
  }finally{db.getConnection=original;}
});
test('all preservation routes enforce administrator tokens and validate version IDs',async()=>{
  const secret=process.env.JWT_SECRET,original=service.list;
  process.env.JWT_SECRET='preservation-test-secret';
  const app=express();app.use('/api/admin',require('../src/routes/adminDashboardRoutes'));
  app.use((error,req,res,next)=>res.status(error.statusCode||500).json({success:false}));
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const url=`http://127.0.0.1:${server.address().port}/api/admin/preservation`;
  const headers=role=>({Authorization:'Bearer '+jwt.sign({id:1,email:'admin@evsu.edu.ph',role},process.env.JWT_SECRET)});
  try{
    for(const [method,path] of [['GET',''],['POST','/records/1/verify'],['POST','/records/1/archive'],['POST','/backups']]){
      assert.equal((await fetch(url+path,{method})).status,401);
      for(const role of ['student','adviser','department_head'])assert.equal((await fetch(url+path,{method,headers:headers(role)})).status,403);
    }
    service.list=async()=>({records:[],backups:[]});
    for(const role of ['admin','administrator'])assert.equal((await fetch(url,{headers:headers(role)})).status,200);
    assert.equal((await fetch(url+'/records/invalid/verify',{method:'POST',headers:headers('admin')})).status,400);
    service.list=async()=>{throw new Error('database unavailable');};
    assert.equal((await fetch(url,{headers:headers('admin')})).status,500);
  }finally{
    service.list=original;if(secret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=secret;
    await new Promise(resolve=>server.close(resolve));
  }
});
