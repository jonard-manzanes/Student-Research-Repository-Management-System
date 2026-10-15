const {test}=require('node:test');
const assert=require('node:assert/strict');
const db=require('../src/db/database');
const service=require('../src/services/academicProfileService');
test('academic selection validates membership and database failures',async()=>{
  const original=db.execute;
  try {
    db.execute=async(sql,args)=>{assert.deepEqual(args,[2,1]);return [[{id:2}]];};
    await service.validateSelection({department_id:1,program_id:2});
    db.execute=async()=>[[]];
    await assert.rejects(service.validateSelection({department_id:1,program_id:2}),{statusCode:400});
    db.execute=async()=>{throw new Error('database unavailable');};
    await assert.rejects(service.validateSelection({department_id:1,program_id:2}),/database unavailable/);
  } finally {db.execute=original;}
});
test('profile update restricts account and commits or rolls back',async()=>{
  const original=db.getConnection;
  let active=true, valid=true, committed=0, rolledBack=0, released=0;
  db.getConnection=async()=>({beginTransaction:async()=>{},execute:async(sql,args)=>{
    if(sql.startsWith('SELECT id FROM users')) {assert.deepEqual(args,[7]);return [active?[{id:7}]:[]];}
    if(sql.startsWith('SELECT p.id')) return [valid?[{id:2}]:[]];
    assert.deepEqual(args,[1,2,7]);return [{affectedRows:1}];
  },commit:async()=>{committed++;},rollback:async()=>{rolledBack++;},release:()=>{released++;}});
  try {
    await service.update(7,{department_id:1,program_id:2});
    active=false; await assert.rejects(service.update(7,{department_id:1,program_id:2}),{statusCode:403});
    active=true;valid=false;await assert.rejects(service.update(7,{department_id:1,program_id:2}),{statusCode:400});
    assert.equal(committed,1);assert.equal(rolledBack,2);assert.equal(released,3);
  }finally{db.getConnection=original;}
});
