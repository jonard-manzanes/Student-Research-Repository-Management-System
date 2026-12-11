const {test,after} = require('node:test');
const assert=require('node:assert/strict');
const express=require('express'),jwt=require('jsonwebtoken');
const db=require('../src/db/database');
const users=require('../src/models/userModel');
const eligibility=require('../src/services/enrollmentEligibilityService');
const model=require('../src/models/adminAnalyticsModel');
after(()=>db.end());
test('HTTP analytics and reports require admins, validate input, isolate snapshots and export the previewed counts',async()=>{
  const original={find:users.findSafeById,restriction:eligibility.restriction,analytics:model.analytics,execute:db.execute,secret:process.env.JWT_SECRET};
  process.env.JWT_SECRET='analytics-test-secret';
  const roles={1:'administrator',2:'admin',3:'student',4:'adviser',5:'department_head',6:'administrator'};
  users.findSafeById=async id=>({id,role:roles[id],is_active:id===6?0:1,email_verified_at:'2026-01-01',account_status:'approved'});
  eligibility.restriction=async()=>null;
  db.execute=async(sql,values)=>[[{id:values[0]}]];
  let queries=0;
  model.analytics=async(id,filters)=>{
    queries++;
    return {...model.build([{id:1,name:'Engineering'}],[{id:1,name:'Civil',department_id:1}],[],[{department_id:1,program_id:1,status:'approved',count:4,month:'2026-01',year:'2026'}]),
      appliedFilters:filters,options:{departments:[{id:1,name:'Engineering'}],programs:[{id:1,name:'Civil',department_id:1}]},notes:model.NOTES,generatedAt:'2026-12-11T04:00:00Z',academicPeriods:[]};
  };
  const app=express();app.use(express.json());app.use('/api/admin',require('../src/routes/adminDashboardRoutes'));
  app.use((error,req,res,next)=>res.status(error.statusCode||500).json({success:false,message:error.message}));
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base='http://127.0.0.1:'+server.address().port+'/api/admin';
  const headers=id=>({'Content-Type':'application/json',Authorization:'Bearer '+jwt.sign({id,email:'test@evsu.edu.ph',role:roles[id]},process.env.JWT_SECRET)});
  try{
    for(const path of ['/analytics','/reports','/reports/'+'a'.repeat(32)+'/export/pdf']){
      const method=path==='/reports'?'POST':'GET';
      assert.equal((await fetch(base+path,{method})).status,401);
      for(const id of [3,4,5,6])assert.equal((await fetch(base+path,{method,headers:headers(id)})).status,403);
    }
    assert.equal(queries,0);
    assert.equal((await fetch(base+'/analytics?departmentId=bad',{headers:headers(1)})).status,400);
    assert.equal((await fetch(base+'/reports',{method:'POST',headers:headers(1),body:JSON.stringify({type:'bad'})})).status,400);
    const response=await fetch(base+'/analytics',{headers:headers(2)});assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
    const generated=await fetch(base+'/reports',{method:'POST',headers:headers(1),body:JSON.stringify({type:'institution',departmentId:'1'})});
    assert.equal(generated.status,201);const report=(await generated.json()).data;
    assert.equal(report.summary.find(s=>s.label==='Submitted manuscripts').value,4);
    const queryCount=queries;
    assert.equal((await fetch(base+`/reports/${report.id}/export/csv`,{headers:headers(2)})).status,404);
    const csv=await fetch(base+`/reports/${report.id}/export/csv`,{headers:headers(1)});assert.equal(csv.status,200);assert.match(csv.headers.get('content-type'),/text\/csv/);assert.match(await csv.text(),/"Submitted manuscripts","4"/);
    const pdf=await fetch(base+`/reports/${report.id}/export/pdf`,{headers:headers(1)});assert.equal(pdf.status,200);assert.equal(pdf.headers.get('cache-control'),'no-store');assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
    assert.equal(queries,queryCount,'exports must not query new statistics');
    assert.equal((await fetch(base+`/reports/${report.id}/export/html`,{headers:headers(1)})).status,400);
    const now=Date.now;try{Date.now=()=>now()+11*60*1000;assert.equal((await fetch(base+`/reports/${report.id}/export/csv`,{headers:headers(1)})).status,404);}finally{Date.now=now;}
    model.analytics=async()=>{throw new Error('database unavailable');};
    assert.equal((await fetch(base+'/analytics',{headers:headers(1)})).status,500);
  }finally{
    users.findSafeById=original.find;eligibility.restriction=original.restriction;model.analytics=original.analytics;db.execute=original.execute;
    if(original.secret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=original.secret;
    await new Promise(resolve=>server.close(resolve));
  }
});
