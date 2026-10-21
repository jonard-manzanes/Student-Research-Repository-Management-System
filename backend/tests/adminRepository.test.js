const { test, after } = require('node:test');
require('./helpers/approvedAdviserSession')(test);
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('../src/db/database');
const model = require('../src/models/historicalImportModel');
after(()=>db.end());

test('historical imports accept omitted source and prior approval text while validating supplied values',()=>{
  const {metadata}=require('../src/validators/historicalImportValidation');
  const input={title:'Historical study',abstract:'Original abstract',keywords:['research'],authors:['Original Author'],adviserName:'Original Adviser',headName:'Original Head',researchYear:2020,departmentId:1,programId:1,publicationAuthorized:false,accessLevel:'institutional'};
  const result=metadata(input);
  assert.equal(result.headName,'Original Head');
  for (const headName of [undefined, null, '', '   ']) assert.throws(()=>metadata({...input,headName}),{statusCode:400});
  assert.equal(result.sourceInformation,'');
  assert.equal(result.approvalEvidence,'');
  assert.equal(result.accessLevel,'public_metadata');
  assert.equal(metadata({...input,accessLevel:'public'}).accessLevel,'public_metadata');
  assert.equal(metadata({...input,accessLevel:undefined}).accessLevel,'public_metadata');
  assert.equal(metadata({...input,sourceInformation:'Existing provenance',approvalEvidence:'Existing evidence'}).sourceInformation,'Existing provenance');
  assert.throws(()=>metadata({...input,sourceInformation:123}),{statusCode:400});
});

test('repository list uses stored eligibility and current version without exposing storage keys', async()=>{
  const queries=[];
  const data=await model.list({execute:async(sql)=>{
    queries.push(sql);
    if(sql.includes('ORDER BY m.created_at')) return [[{id:1,source_type:'student_submission',keywords:'["research"]',account_adviser:'Adviser'}]];
    if(sql.includes('AS name FROM users')) return [[{name:'Lead Author'},{name:'Member'}]];
    return [[]];
  }});
  assert.deepEqual(data.records[0].authors,['Lead Author','Member']);
  assert.deepEqual(data.records[0].keywords,['research']);
  assert.match(queries[0],/AS repository_eligible/);
  assert.match(queries[0],/AS student_qr_eligible/);
  assert.match(queries[0],/r.reviewed_at IS NOT NULL/);
  assert.match(queries[0],/AS historical_qr_available/);
  assert.match(queries[0],/v.version_number=m.current_version/);
  assert.doesNotMatch(queries[0],/v.file_url/);
});
test('detail returns actual version and review history; missing records return 404', async()=>{
  const record={id:7,source_type:'historical_import',authors:'["Original Author"]',keywords:'["history"]'};
  const data=await model.details({execute:async(sql,values)=>{
    assert.deepEqual(values,[7]);
    if(sql.includes('WHERE m.id=?')) return [[{...record}]];
    if(sql.startsWith('SELECT version_number')) return [[{version_number:1,change_summary:'Imported'}]];
    return [[{id:2,decision:'approved',version_number:1}]];
  }},7);
  assert.equal(data.versions[0].version_number,1);
  assert.equal(data.reviews[0].decision,'approved');
  await assert.rejects(model.details({execute:async()=>[[]]},8),{statusCode:404});
});
test('repository transaction rejects inactive admin and rolls back database failures', async()=>{
  const original=db.getConnection;let rollback=0,release=0;
  let active=false;
  db.getConnection=async()=>({beginTransaction:async()=>{},execute:async(sql)=>{
    assert.match(sql,/role IN \('admin','administrator'\)/);return [active ? [{id:1}] : []];
  },commit:async()=>{},rollback:async()=>{rollback++;},release:()=>{release++;}});
  try {
    await assert.rejects(model.transaction(1,()=>assert.fail('must not read data')),{statusCode:403});
    active=true;
    await assert.rejects(model.transaction(1,()=>{throw new Error('database unavailable');}),/database unavailable/);
    assert.equal(rollback,2);assert.equal(release,2);
  } finally {db.getConnection=original;}
});
test('repository routes require admin access and accept legacy admin sessions', async()=>{
  const previousSecret=process.env.JWT_SECRET,original=model.transaction;
  process.env.JWT_SECRET='admin-repository-test-secret';
  const app=express();app.use('/api/admin/repository',require('../src/routes/historicalImportRoutes'));
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const url=`http://127.0.0.1:${server.address().port}/api/admin/repository`;
  const headers=role=>({Authorization:'Bearer '+jwt.sign({id:1,email:'admin@evsu.edu.ph',role},process.env.JWT_SECRET)});
  try {
    for(const path of ['','/1/details']) {
      assert.equal((await fetch(url+path)).status,401);
      for(const role of ['student','adviser','department_head']) assert.equal((await fetch(url+path,{headers:headers(role)})).status,403);
    }
    model.transaction=async(id,run)=>{assert.equal(id,1);return run({execute:async()=>[[]]});};
    for(const role of ['admin','administrator']) {
      const response=await fetch(url,{headers:headers(role)});assert.equal(response.status,200);
      assert.deepEqual((await response.json()).data.records,[]);
    }
    assert.equal((await fetch(url+'/invalid/details',{headers:headers('admin')})).status,400);
    assert.equal((await fetch(url+'/999/details',{headers:headers('admin')})).status,404);
  } finally {
    model.transaction=original;
    if(previousSecret===undefined) delete process.env.JWT_SECRET;else process.env.JWT_SECRET=previousSecret;
    await new Promise(resolve=>server.close(resolve));
  }
});
