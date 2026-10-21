const {test,after}=require('node:test');
require('./helpers/approvedAdviserSession')(test);
const assert=require('node:assert/strict');
const express=require('express');
const jwt=require('jsonwebtoken');
const db=require('../src/db/database');
const model=require('../src/models/adminActivityLogModel');
after(()=>db.end());
test('logs preserve stored details, null dates and unknown targets without inventing results',async()=>{
  let calls=0;
  const data=await model.list(1,run=>run({execute:async(sql,values)=>{
    if(!calls++){assert.deepEqual(values,[1]);return [[{id:1}]];}
    assert.match(sql,/ORDER BY l.created_at DESC,l.id DESC/);
    assert.match(sql,/LEFT JOIN users/);
    return [[{id:7,timestamp:null,userId:null,targetId:null,targetLabel:null,details:null},{id:8,userId:2,targetId:3,targetLabel:'Stored manuscript',details:'Stored description'}]];
  }}));
  assert.equal(data.logs[0].id,'7');assert.equal(data.logs[0].result,null);
  assert.equal(data.logs[0].targetLabel,'No target recorded');assert.equal(data.logs[0].timestamp,null);
  assert.equal(data.logs[1].targetId,'3');assert.equal(data.logs[1].details,'Stored description');
});
test('inactive admin is denied; database failures propagate; empty log lists are supported',async()=>{
  await assert.rejects(model.list(1,run=>run({execute:async()=>[[]]})),{statusCode:403});
  await assert.rejects(model.list(1,run=>run({execute:async()=>{throw new Error('database unavailable');}})),/database unavailable/);
  let calls=0;
  assert.deepEqual(await model.list(1,run=>run({execute:async()=>[calls++ ? [] : [{id:1}]]})),{logs:[]});
});
test('HTTP logs require authentication and administrator role aliases',async()=>{
  const original=model.list,secret=process.env.JWT_SECRET;
  process.env.JWT_SECRET='activity-logs-test-secret';
  const app=express();app.use('/api/admin',require('../src/routes/adminDashboardRoutes'));
  app.use((error,req,res,next)=>res.status(error.statusCode||500).json({success:false}));
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const url=`http://127.0.0.1:${server.address().port}/api/admin/activity-logs`;
  const headers=role=>({Authorization:'Bearer '+jwt.sign({id:1,email:'admin@evsu.edu.ph',role},process.env.JWT_SECRET)});
  try{
    assert.equal((await fetch(url)).status,401);
    for(const role of ['student','adviser','department_head'])assert.equal((await fetch(url,{headers:headers(role)})).status,403);
    model.list=async()=>({logs:[]});
    for(const role of ['admin','administrator']){
      const response=await fetch(url,{headers:headers(role)});assert.equal(response.status,200);
      assert.equal(response.headers.get('cache-control'),'no-store');assert.deepEqual((await response.json()).data.logs,[]);
    }
    model.list=async()=>{throw new Error('database unavailable');};
    assert.equal((await fetch(url,{headers:headers('admin')})).status,500);
  }finally{
    model.list=original;if(secret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=secret;
    await new Promise(resolve=>server.close(resolve));
  }
});
