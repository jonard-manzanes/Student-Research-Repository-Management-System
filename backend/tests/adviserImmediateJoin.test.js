const {test}=require('node:test');
const assert=require('node:assert/strict');
const model=require('../src/models/adviserAssignmentModel');
const queries=[];
let active=null,department=7,valid=true,pending=null;
const connection={execute:async(sql,args)=>{queries.push({sql,args});if(sql.includes('SELECT adviser_id'))return [valid?[{adviser_id:2}]:[]];return [{insertId:42}];}};
require.cache[require.resolve('../src/services/adviserAssignmentTransaction')]={exports:async run=>run(connection)};
model.user=async(id)=>({id,department_id:id===1?7:department,first_name:'Test',last_name:'User'});
model.active=async()=>active;
model.latestRequest=async()=>pending;
model.studentStatus=async()=>({status:'assigned',canSubmit:true});
model.notifyAssigned=async()=>{};model.notify=async()=>{};model.log=async()=>{};
const service=require('../src/services/adviserAssignmentService');
test('joining by code creates an immediate assignment without a pending request',async()=>{
 const status=await service.join(1,{code:'A1B2C3'});
 assert.equal(status.status,'assigned');
 assert(queries.some(q=>q.sql.startsWith('INSERT INTO student_adviser_assignments')&&q.args[2]===1));
 assert(!queries.some(q=>q.sql.startsWith('INSERT INTO adviser_join_requests')));
});
test('existing pending requests are cancelled when joining by code',async()=>{
 pending={id:9,status:'pending'};await service.join(1,{code:'A1B2C3'});
 assert(queries.some(q=>q.sql.includes("status='cancelled'")&&q.args[1]===9));pending=null;
});
test('assignment, department and code restrictions remain enforced',async()=>{
 active={id:42};await assert.rejects(service.join(1,{code:'A1B2C3'}),/already have/);active=null;
 department=8;await assert.rejects(service.join(1,{code:'A1B2C3'}),/same department/);department=7;
 valid=false;await assert.rejects(service.join(1,{code:'A1B2C3'}),/invalid, expired or revoked/);
});
