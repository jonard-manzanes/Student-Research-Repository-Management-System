const { test, after } = require('node:test');
require('./helpers/approvedAdviserSession')(test);
const assert = require('node:assert/strict');
const db = require('../src/db/database');
const bcrypt = require('bcryptjs');
const express = require('express');
const jwt = require('jsonwebtoken');
const service = require('../src/services/adminUserService');
const userModel = require('../src/models/userModel');
const emailVerification = require('../src/services/emailVerificationService');
after(() => db.end());
const input = { firstName:'Test',lastName:'User',email:'test@evsu.edu.ph',role:'student',status:'Active',departmentId:'1',programId:'2',password:'Test-password-123' };
test('validates roles, email, password and academic identifiers', () => {
  assert.doesNotThrow(() => service.validate(input,true));
  for (const change of [{role:'owner'},{email:'test@example.com'},{password:'short'},{departmentId:'-1'},{status:'Unknown'},{firstName:''}]) {
    assert.throws(() => service.validate({...input,...change},true), error => error.statusCode === 400);
  }
});
test('admin-created account is explicitly unverified and receives the shared verification email', async () => {
  const original = db.getConnection;
  const originalFind = userModel.findSafeById;
  const originalIssue = emailVerification.issue;
  let issued, issueOptions;
  userModel.findSafeById = async id => ({ id, email: input.email, first_name: input.firstName, is_active: 1, email_verified_at: null });
  emailVerification.issue = async (user, options) => { issued = user; issueOptions = options; };
  let committed=false,released=false,insert,insertSql;
  db.getConnection = async () => ({ beginTransaction:async()=>{},commit:async()=>{committed=true;},rollback:async()=>{},release:()=>{released=true;},
    query:async()=>[[{Type:"enum('student','adviser','department_head','admin')"}]],
    execute:async(sql,values)=>{
      if(sql.startsWith('INSERT INTO users')) {insertSql=sql;insert=values; return [{insertId:12}];}
      if(sql.startsWith('INSERT INTO activity_logs')) {assert.equal(values[1],'user_created');return [{}];}
      return [[{id:1}]];
    }
  });
  try {
    assert.deepEqual(await service.save(1,undefined,{...input,firstName:'  jUAN cARLOS ',lastName:'DELA CRUZ  '}),{id:'12',verificationRequired:true});
    assert.deepEqual(insert.slice(0,2),['Juan Carlos','Dela Cruz']);
    assert.equal(await bcrypt.compare(input.password,insert[7]),true);
    assert.equal(insert[3],'student');
    assert.match(insertSql, /email_verified_at\) VALUES\(\?,\?,\?,\?,\?,\?,\?,\?,NULL\)/);
    assert.deepEqual(issued, { id: 12, email: input.email, first_name: input.firstName, is_active: 1, email_verified_at: null });
    assert.deepEqual(issueOptions, { source: 'admin' });
    assert.ok(committed && released);
  } finally {db.getConnection=original;userModel.findSafeById=originalFind;emailVerification.issue=originalIssue;}
});
test('self-deactivation is rejected and rolled back', async () => {
  const original=db.getConnection;let rolledBack=false;
  db.getConnection=async()=>({beginTransaction:async()=>{},commit:async()=>assert.fail('must not commit'),rollback:async()=>{rolledBack=true;},release:()=>{},execute:async()=>[[{id:1,role:'admin',is_active:1}]]});
  try {
    await assert.rejects(service.save(1,'1',{...input,role:'administrator',status:'Inactive',departmentId:null,programId:null}),{statusCode:409});
    assert.ok(rolledBack);
  } finally {db.getConnection=original;}
});
test('inactive administrators cannot list users and database errors propagate', async () => {
  const original=db.execute;
  try {
    db.execute=async()=>[[]];
    await assert.rejects(service.list(1),{statusCode:403});
    db.execute=async()=>{throw new Error('database unavailable');};
    await assert.rejects(service.list(1),/database unavailable/);
  } finally {db.execute=original;}
});
test('user endpoints reject missing tokens and non-admin roles; both admin role spellings work', async () => {
  const original=service.list, originalFind=userModel.findSafeById, previousSecret=process.env.JWT_SECRET;
  process.env.JWT_SECRET='admin-users-test-secret';
  const app=express();
  app.use(express.json());
  app.use('/api/admin',require('../src/routes/adminDashboardRoutes'));
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const url=`http://127.0.0.1:${server.address().port}/api/admin/users`;
  const headers=role=>({Authorization:'Bearer '+jwt.sign({id:1,email:'admin@evsu.edu.ph',role},process.env.JWT_SECRET)});
  try {
    for(const [method,path] of [['GET',''],['POST',''],['PATCH','/2'],['DELETE','/2']]) {
      assert.equal((await fetch(url+path,{method})).status,401);
      for(const role of ['student','adviser','department_head']) assert.equal((await fetch(url+path,{method,headers:headers(role)})).status,403);
    }
    service.list=async()=>({users:[],departments:[],programs:[]});
    userModel.findSafeById=async id=>({id,role:'admin',is_active:1,email_verified_at:new Date(),account_status:'approved'});
    for(const role of ['admin','administrator']) {
      const response=await fetch(url,{headers:headers(role)});
      assert.equal(response.status,200);
      assert.deepEqual((await response.json()).data.users,[]);
    }
    assert.equal((await fetch(url+'/invalid',{method:'PATCH',headers:headers('admin')})).status,400);
    assert.equal((await fetch(url+'/invalid',{method:'DELETE',headers:headers('admin')})).status,400);
  } finally {
    service.list=original;
    userModel.findSafeById=originalFind;
    if(previousSecret===undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET=previousSecret;
    await new Promise(resolve=>server.close(resolve));
  }
});

test('deletion commits an audit entry and rolls back protected accounts and linked records', async () => {
  const original = db.getConnection;
  try {
    for (const scenario of ['success', 'self', 'missing', 'member', 'linked', 'inactive', 'database']) {
      let committed = false, rolledBack = false, released = false, deleted = false, audited = false;
      db.getConnection = async () => ({
        beginTransaction: async () => {}, commit: async () => { committed = true; },
        rollback: async () => { rolledBack = true; }, release: () => { released = true; },
        execute: async (sql, values) => {
          if (sql.includes('AND is_active=1')) return [scenario === 'inactive' ? [] : [{ id: 1 }]];
          if (sql.includes('first_name,last_name')) return [scenario === 'missing' ? [] : [{ id: 2, first_name: 'Test', last_name: 'User' }]];
          if (sql.includes('manuscript_members')) return [[{ total: scenario === 'member' ? 1 : 0 }]];
          if (sql.startsWith('DELETE')) {
            if (scenario === 'linked') throw Object.assign(new Error('foreign key'), { code: 'ER_ROW_IS_REFERENCED_2' });
            if (scenario === 'database') throw new Error('database unavailable');
            deleted = true;
          }
          if (sql.startsWith('INSERT INTO activity_logs')) { audited = true; assert.equal(values[1], 'user_deleted'); }
          return [[]];
        },
      });
      if (scenario === 'success') {
        assert.deepEqual(await service.remove(1, '2'), { id: '2' });
        assert.ok(committed && deleted && audited && !rolledBack);
      } else {
        await assert.rejects(service.remove(1, scenario === 'self' ? '1' : '2'), scenario === 'database' ? /database unavailable/ : { statusCode: scenario === 'missing' ? 404 : scenario === 'inactive' ? 403 : 409 });
        assert.ok(rolledBack && !committed);
      }
      assert.ok(released);
    }
  } finally { db.getConnection = original; }
});
