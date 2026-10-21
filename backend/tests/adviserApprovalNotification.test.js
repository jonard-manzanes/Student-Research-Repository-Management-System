const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const db=require('../src/db/database');
const model=require('../src/models/adviserReviewModel');
after(()=>db.end());
async function review(options={}) {
 const original=db.getConnection, notices=[];
 const state={committed:false,rolledBack:false,released:false};
 const connection={beginTransaction:async()=>{},commit:async()=>{state.committed=true;},rollback:async()=>{state.rolledBack=true;},release:()=>{state.released=true;},execute:async(sql,values)=>{
  if(sql.includes('FROM manuscript_members'))return [options.members || []];
  if(sql.includes('FROM manuscripts'))return [options.unassigned?[]:[{id:41,student_id:7,department_head_id:9,title:'Flood Sensors',current_version:2}]];
  if(sql.includes('FROM manuscript_versions'))return [[{id:42}]];
  if(sql.includes('SELECT id FROM reviews'))return [options.duplicate?[{id:1}]:[]];
  if(sql.includes('SELECT department_id'))return [[{department_id:1}]];
  if(sql.includes('FROM users'))return [options.noHead?[]:[{id:9}]];
  if(sql.includes('INSERT INTO notifications')){
   if(values[2]==='Manuscript approved by adviser'&&options.failNotice)throw new Error('Notification insert failed');
   notices.push({sql,values});
  }
  return [{affectedRows:1}];
 }};
 db.getConnection=async()=>connection;
 try {await model.applyReviewDecision({adviserId:8,manuscriptId:41,decision:options.decision||'approved',remarks:'Ready for head review',dueDate:'2099-12-01'});return {state,notices};}
 catch(error){error.state=state;error.notices=notices;throw error;}
 finally{db.getConnection=original;}
}
test('adviser approval notifies the student and head in the approval transaction',async()=>{
 const {state,notices}=await review();
 assert.equal(notices.length,2); assert.equal(notices[0].values[0],9);
 assert.equal(notices[1].values[0],7);assert.equal(notices[1].values[1],41);
 assert.equal(notices[1].values[2],'Manuscript approved by adviser');
 assert.match(notices[1].values[3],/Version 2.*Flood Sensors.*forwarded to the department head for review/);
 assert.equal(state.committed,true);assert.equal(state.rolledBack,false);assert.equal(state.released,true);
});
test('adviser approval alerts every manuscript student once and preserves the head notice',async()=>{
 const {notices}=await review({members:[{student_id:7},{student_id:10},{student_id:11},{student_id:10}]});
 assert.deepEqual(notices.map(n=>n.values[0]),[9,7,10,11]);
 assert.equal(notices.filter(n=>n.values[2]==='Manuscript approved by adviser').length,3);
});
test('adviser revision requests notify the owner and coauthors once each',async()=>{
 const {state,notices}=await review({decision:'revision_required',members:[{student_id:7},{student_id:10}]});
 assert.deepEqual(notices.map(n=>n.values[0]),[7,10]);
 assert.ok(notices.every(n=>n.values[2]==='Manuscript revision requested'&&n.values[4]==='revision'));
 assert.equal(state.committed,true);
});
for(const [name,options,status] of [['unassigned adviser',{unassigned:true},404],['duplicate review',{duplicate:true},409],['missing department head',{noHead:true},409]])
 test(name+' creates no approval notifications',async()=>{
  await assert.rejects(review(options),error=>error.statusCode===status&&error.notices.length===0&&error.state.rolledBack&&error.state.released);
 });
test('student notification failure rolls back approval',async()=>{
 await assert.rejects(review({failNotice:true}),error=>/Notification insert failed/.test(error.message)&&!error.state.committed&&error.state.rolledBack&&error.state.released);
});
