const { test,before,after } = require('node:test');
const assert = require('node:assert/strict');
require('dotenv').config({quiet:true});
const mysql = require('mysql2/promise');
const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('../src/db/database');
const users = require('../src/models/userModel');
const eligibility = require('../src/services/enrollmentEligibilityService');
const management = require('../src/services/enrollmentManagementService');
const imports = require('../src/services/enrollmentImportService');
const notification = require('../src/services/enrollmentNotificationService');
const email = require('../src/services/emailService');
const original = { execute:db.execute,query:db.query,getConnection:db.getConnection,sendOrLog:email.sendOrLog };
const database = 'rrms_enrollment_test_' + require('node:crypto').randomBytes(8).toString('hex');
let admin,pool,server,base,created = false,batchId,secondId,studentId,peerId,token;
const delivered = [];
const person = {first_name:'Juan Carlos',middle_name:'Miguel',last_name:'Dela Cruz',email:'juan@evsu.edu.ph'};
const batchInput = records => ({name:'Official fourth-year list',academic_year:'2026-2027',semester:'First semester',start_date:'2000-01-01',expiration_date:'2099-12-31',records});
const identity = (id,role='department_head') => jwt.sign({id,role,email:'head@evsu.edu.ph'},process.env.JWT_SECRET,{expiresIn:'1h'});
async function api(path,body,auth,method='POST') {
  const response = await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(auth ? {Authorization:'Bearer '+auth}:{})},...(body === undefined ? {}:{body:JSON.stringify(body)})});
  return {status:response.status,body:await response.json()};
}
async function login(emailAddress=person.email) {return api('/api/auth/login',{email:emailAddress,password:'Password123!'});}
async function verify(id) {
  const value = require('node:crypto').randomBytes(32).toString('hex');
  await require('../src/models/emailVerificationModel').create({userId:id,tokenHash:require('../src/utils/authTokens').hashToken(value),ttlMinutes:10});
  return api('/api/auth/verify-email',{token:value});
}
before(async () => {
  admin = await db.getConnection();
  const definitions = [];
  for (const name of ['departments','programs','users','manuscripts','manuscript_members','manuscript_versions','notifications','activity_logs','email_verification_tokens','user_presence_sessions']) {
    const [[row]] = await admin.query('SHOW CREATE TABLE '+name);definitions.push(row['Create Table']);
  }
  await admin.query('CREATE DATABASE '+database);created = true;await admin.query('USE '+database);
  for (const definition of definitions) await admin.query(definition);
  await require('../scripts/migrateEnrollment')(admin);
  await require('../scripts/migrateEnrollment')(admin); // repeatability
  pool = mysql.createPool({host:process.env.DB_HOST,port:process.env.DB_PORT || 3306,user:process.env.DB_USER,password:process.env.DB_PASSWORD,database,connectionLimit:5});
  db.execute = pool.execute.bind(pool);db.query = pool.query.bind(pool);db.getConnection = pool.getConnection.bind(pool);
  email.sendOrLog = async mail => {delivered.push(mail);};
  await db.query("INSERT INTO departments(id,name) VALUES(1,'Enrollment Test Department'),(2,'Other Department')");
  await db.query("INSERT INTO programs(id,department_id,name,code) VALUES(1,1,'Test Program','TP'),(2,2,'Other Program','OP')");
  for (const [id,department] of [[1,1],[2,2]]) await db.execute("INSERT INTO users(id,first_name,last_name,email,password_hash,role,department_id,email_verified_at) VALUES(?,'Department','Head',?,'unused','department_head',?,UTC_TIMESTAMP())",[id,'head'+id+'@evsu.edu.ph',department]);
  const app = express();app.use(express.json({limit:'2mb'}));
  app.use('/api/auth',require('../src/routes/authRoutes'));
  app.use('/api/head/enrollment',require('../src/routes/enrollmentRoutes'));
  app.use('/api/manuscripts',require('../src/routes/manuscriptRoutes'));
  app.get('/protected',require('../src/middleware/authMiddleware'),(req,res) => res.json({success:true}));
  app.use((error,req,res,next) => {res.status(error.statusCode || 500).json({success:false,message:error.message});});
  process.env.JWT_SECRET ||= 'enrollment-integration-secret';
  server = app.listen(0,'127.0.0.1');await new Promise(resolve => server.once('listening',resolve));base = 'http://127.0.0.1:'+server.address().port;
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  db.execute=original.execute;db.query=original.query;db.getConnection=original.getConnection;email.sendOrLog=original.sendOrLog;
  if (pool) await pool.end();
  if (admin) {
    // Only the disposable schema created by this test may be removed.
    if (created && /^rrms_enrollment_test_[a-f0-9]{16}$/.test(database)) await admin.query('DROP DATABASE '+database);
    admin.release();
  }
  await db.end();
});
test('normalizes verified identifiers and harmless name formatting',() => {
  assert.equal(eligibility.normalizeEmail(' JUAN@EVSU.EDU.PH '),person.email);
  assert.equal(eligibility.normalizeName(' DÉLA-CRUZ '),eligibility.normalizeName('Dela Cruz'));
});
test('registration succeeds without an enrollment record and preserves department/program',async() => {
  const result = await api('/api/auth/register',{first_name:person.first_name,middle_initial:'M.',last_name:person.last_name,email:person.email,password:'Password123!',department_id:1,program_id:1});
  assert.equal(result.status,201);studentId=result.body.data.user.id;
  assert.equal((await users.findSafeById(studentId)).email_verified_at,null);
});
test('unverified email cannot claim enrollment or log in',async() => {
  const result=await login();assert.equal(result.status,403);assert.equal(result.body.code,'EMAIL_NOT_VERIFIED');
});
test('email verification preserves pending account and displays the requested message',async() => {
  const result=await verify(studentId);assert.equal(result.status,200);assert.match(result.body.message,/enrollment has not yet been verified/);
  assert.equal((await eligibility.eligibility(await users.findSafeById(studentId))).status,'pending');
});
test('safe rollout does not lock out existing students before lists are prepared',async() => {
  assert.equal((await login()).status,200);
  await assert.rejects(management.enforcement(1,{enabled:true}),/Prepare an enrollment batch/);
});
test('template contains exactly four columns; CSV and Excel preview validate real files',async() => {
  const file=Buffer.from(await imports.template());const workbook=new (require('exceljs').Workbook)();await workbook.xlsx.load(file);
  assert.deepEqual(workbook.worksheets[0].getRow(1).values.slice(1),['First Name','Middle Name','Last Name','Institutional Email Address']);
  workbook.worksheets[0].addRow([person.first_name,'',person.last_name,person.email]);
  assert.equal((await imports.preview({originalname:'students.xlsx',buffer:Buffer.from(await workbook.xlsx.writeBuffer())})).errors.length,0);
  const csv='First Name,Middle Name,Last Name,Institutional Email Address\nJuan Carlos,,Dela Cruz,juan@evsu.edu.ph\n';
  assert.equal((await imports.preview({originalname:'students.csv',buffer:Buffer.from(csv)})).records[0].middle_name,'');
});
test('rejects duplicate emails, malformed rows, formulas, wrong headers and invalid periods',async() => {
  assert.equal(imports.validateRecords([person,{...person,email:' JUAN@EVSU.EDU.PH '}]).errors.length,1);
  assert.ok(imports.validateRecords([{...person,email:'bad',first_name:''}]).errors.length>=2);
  await assert.rejects(imports.preview({originalname:'students.csv',buffer:Buffer.from('Student ID,Email\n1,a@evsu.edu.ph')}),/exactly these columns/);
  await assert.rejects(imports.preview({originalname:'students.pdf',buffer:Buffer.from('bad')}),/Excel/);
  const workbook=new (require('exceljs').Workbook)();const sheet=workbook.addWorksheet('Test');sheet.addRow(['First Name','Middle Name','Last Name','Institutional Email Address']);sheet.addRow([{formula:'1+1'},'',person.last_name,person.email]);
  await assert.rejects(imports.preview({originalname:'students.xlsx',buffer:Buffer.from(await workbook.xlsx.writeBuffer())}),/Formulas/);
  assert.throws(() => management.period({start_date:'2026-02-30',expiration_date:'2026-12-31'}),/valid/);
  assert.deepEqual(management.period({start_date:'2026-01-31',months:3}),{start:'2026-01-31',end:'2026-04-30'});
});
test('accepts Excel automatic email links but rejects mismatched targets and formulas',async() => {
  const workbook = new (require('exceljs').Workbook)();
  const sheet = workbook.addWorksheet('Students');
  sheet.addRow(['First Name','Middle Name','Last Name','Institutional Email Address']);
  sheet.addRow([person.first_name,'',person.last_name,{text:person.email,hyperlink:'mailto:'+person.email}]);
  const preview = () => workbook.xlsx.writeBuffer().then(buffer => imports.preview({originalname:'students.xlsx',buffer:Buffer.from(buffer)}));
  let result = await preview();assert.equal(result.errors.length,0);assert.equal(result.records[0].email,person.email);
  sheet.getCell('D2').value = {text:' JUAN@EVSU.EDU.PH ',hyperlink:'MAILTO:JUAN@EVSU.EDU.PH'};
  result = await preview();assert.equal(result.records[0].email,person.email);
  for (const value of [
    {text:person.email,hyperlink:'mailto:someoneelse@evsu.edu.ph'},
    {text:person.email,hyperlink:'https://example.com'},
    {formula:'HYPERLINK("mailto:juan@evsu.edu.ph","juan@evsu.edu.ph")',result:person.email},
  ]) {
    sheet.getCell('D2').value = value;
    await assert.rejects(preview(),/Formulas, rich text/);
  }
  sheet.getCell('A2').value = {text:person.first_name,hyperlink:'mailto:'+person.email};
  sheet.getCell('D2').value = person.email;
  await assert.rejects(preview(),/Formulas, rich text/);
});
test('import matches existing verified student automatically; does not activate accounts',async() => {
  const result=await management.importBatch(1,batchInput([person]));batchId=result.id;assert.equal(result.imported,1);
  assert.equal((await eligibility.eligibility(await users.findSafeById(studentId))).status,'verified');
  await notification.deliverPending(1);
  assert.ok(delivered.some(mail => /Enrollment verified/.test(mail.subject)));
});
test('enabling enforcement blocks pending accounts and permits verified matching login',async() => {
  await management.enforcement(1,{enabled:true});
  const result=await login();assert.equal(result.status,200);token=result.body.data.token;
  assert.equal((await api('/protected',undefined,token,'GET')).status,200);
});
test('same email cannot register twice or claim enrollment using another password',async() => {
  const result=await api('/api/auth/register',{first_name:'Impostor',last_name:'User',email:' JUAN@EVSU.EDU.PH ',password:'Password123!',department_id:1,program_id:1});assert.equal(result.status,409);
  assert.equal((await api('/api/auth/login',{email:person.email,password:'WrongPassword123!'})).status,401);
});
test('student registered under wrong department or significant name mismatch requires review',async() => {
  const account=await users.findSafeById(studentId);
  assert.deepEqual((await eligibility.eligibility({...account,department_id:2})),{status:'pending',review:true});
  assert.equal((await eligibility.eligibility({...account,first_name:'Someone Else'})).review,true);
  assert.equal((await eligibility.eligibility({...account,first_name:'JUAN-CARLOS',last_name:'dela-cruz'})).status,'verified');
});
test('pending verified account cannot log in and later gains access without registering again',async() => {
  const result=await api('/api/auth/register',{first_name:'Maria',last_name:'Santos',email:'maria@evsu.edu.ph',password:'Password123!',department_id:1,program_id:1});peerId=result.body.data.user.id;
  await verify(peerId);
  const blocked=await login('maria@evsu.edu.ph');assert.equal(blocked.status,403);assert.equal(blocked.body.code,'ENROLLMENT_PENDING');assert.equal(blocked.body.data,undefined);
  await management.addStudent(1,{batch_id:batchId,first_name:'Maria',last_name:'Santos',email:'maria@evsu.edu.ph'});
  assert.equal((await login('maria@evsu.edu.ph')).status,200);
});
test('list before registration remains unregistered until account verifies',async() => {
  await management.addStudent(1,{batch_id:batchId,first_name:'Ana',last_name:'Reyes',email:'ana@evsu.edu.ph'});
  let list=await management.list(1,{search:'ana@'});assert.equal(list.items[0].registration_status,'Not Registered');
  const result=await api('/api/auth/register',{first_name:'Ana',last_name:'Reyes',email:'ana@evsu.edu.ph',password:'Password123!',department_id:1,program_id:1});
  assert.equal((await login('ana@evsu.edu.ph')).body.code,'EMAIL_NOT_VERIFIED');await verify(result.body.data.user.id);
  assert.equal((await login('ana@evsu.edu.ph')).status,200);
});
test('batch future start and expiration reject login with distinct messages and no token',async() => {
  await management.editBatch(1,batchId,{start_date:'2090-01-01',expiration_date:'2099-12-31'});
  let result=await login();assert.equal(result.status,403);assert.equal(result.body.code,'ENROLLMENT_UPCOMING');
  await management.editBatch(1,batchId,{start_date:'2000-01-01',expiration_date:'2001-01-01'});
  result=await login();assert.equal(result.status,403);assert.equal(result.body.code,'ENROLLMENT_EXPIRED');assert.equal(result.body.data,undefined);
});
test('expiry rejects existing token on protected API and revokes its stored session',async() => {
  const result=await api('/protected',undefined,token,'GET');assert.equal(result.status,401);assert.equal(result.body.code,'ENROLLMENT_EXPIRED');
  const [[state]]=await db.query('SELECT revoked_at FROM user_presence_sessions WHERE token_hash=?',[require('../src/utils/authTokens').hashToken(token)]);assert.ok(state.revoked_at);
});
test('batch extension restores eligibility but expired session cannot be reused',async() => {
  await management.editBatch(1,batchId,{start_date:'2000-01-01',expiration_date:'2099-12-31'});
  assert.equal((await api('/protected',undefined,token,'GET')).status,401);
  const result=await login();assert.equal(result.status,200);token=result.body.data.token;
});
test('record revocation and restoration affect login without deleting enrollment history',async() => {
  const list=await management.list(1,{search:person.email}),record=list.items[0];
  await management.editRecord(1,record.id,{revoked:true});assert.equal((await login()).body.code,'ENROLLMENT_REVOKED');
  await management.editRecord(1,record.id,{revoked:false});assert.equal((await login()).status,200);
  assert.equal((await management.list(1,{search:person.email})).items.length,1);
});
test('new valid batch renews expired student and preserves old enrollment',async() => {
  await management.editBatch(1,batchId,{start_date:'2000-01-01',expiration_date:'2001-01-01'});
  const result=await management.importBatch(1,batchInput([person,{first_name:'Maria',last_name:'Santos',email:'maria@evsu.edu.ph'}]));secondId=result.id;
  assert.equal((await login()).status,200);
  const list=await management.list(1,{search:person.email});assert.equal(list.items.length,2);
});
test('one valid batch wins over revoked records; student restriction overrides all batches',async() => {
  const list=await management.list(1,{batch_id:batchId,search:person.email});await management.editRecord(1,list.items[0].id,{revoked:true});
  assert.equal((await login()).status,200);
  await management.restrictStudent(1,studentId,{restricted:true});assert.equal((await login()).body.code,'ENROLLMENT_REVOKED');
  await management.restrictStudent(1,studentId,{restricted:false});assert.equal((await login()).status,200);
});
test('individual extension survives batch expiration; duplicate insert is rolled back',async() => {
  const record=(await management.list(1,{batch_id:secondId,search:person.email})).items[0];
  await management.editRecord(1,record.id,{start_date:'2000-01-01',expiration_date:'2099-12-31'});
  await management.editBatch(1,secondId,{start_date:'2000-01-01',expiration_date:'2001-01-01'});
  assert.equal((await login()).status,200);
  await assert.rejects(management.addStudent(1,{...person,batch_id:secondId}),{statusCode:409});
});
test('department head cannot manage another department or supply a forged department',async() => {
  const record=(await management.list(1,{search:person.email})).items[0];
  await assert.rejects(management.editRecord(2,record.id,{revoked:true}),{statusCode:404});
  await assert.rejects(management.editBatch(2,batchId,{start_date:'2000-01-01',expiration_date:'2099-12-31'}),{statusCode:404});
  await assert.rejects(management.restrictStudent(2,studentId,{restricted:true}),{statusCode:404});
  await assert.rejects(management.addStudent(2,{...person,batch_id:batchId}),{statusCode:404});
  const result=await management.importBatch(2,{...batchInput([{...person,email:'other@evsu.edu.ph'}]),department_id:1});
  const [[batch]]=await db.query('SELECT department_id FROM enrollment_batches WHERE id=?',[result.id]);assert.equal(batch.department_id,2);
});
test('deactivated student remains blocked after a valid enrollment import',async() => {
  await db.execute('UPDATE users SET is_active=0 WHERE id=?',[studentId]);
  await management.importBatch(1,batchInput([person]));assert.equal((await login()).status,403);
  assert.equal((await users.findSafeById(studentId)).is_active,0);
  await db.execute('UPDATE users SET is_active=1 WHERE id=?',[studentId]);
});
test('restricted group member remains an author; eligible peer keeps shared manuscript access',async() => {
  await management.editBatch(1,secondId,{start_date:'2000-01-01',expiration_date:'2099-12-31'});
  await db.execute("INSERT INTO manuscripts(id,student_id,title,status) VALUES(1,?,'Protected shared research','draft')",[studentId]);
  await db.execute('INSERT INTO manuscript_members(manuscript_id,student_id,is_lead) VALUES(1,?,1),(1,?,0)',[studentId,peerId]);
  const peerLogin=await login('maria@evsu.edu.ph');const ownLogin=await login();
  await management.restrictStudent(1,studentId,{restricted:true});
  assert.equal((await api('/api/manuscripts',undefined,ownLogin.body.data.token,'GET')).status,401);
  const shared=await api('/api/manuscripts',undefined,peerLogin.body.data.token,'GET');assert.equal(shared.status,200);assert.equal(shared.body.data.items[0].id,1);
  const [[count]]=await db.query('SELECT COUNT(*) count FROM manuscript_members WHERE manuscript_id=1');assert.equal(count.count,2);
  await management.restrictStudent(1,studentId,{restricted:false});assert.equal((await api('/api/manuscripts',undefined,(await login()).body.data.token,'GET')).status,200);
});
test('unchanged states do not duplicate notifications; mutations write activity logs',async() => {
  await notification.reconcile(1);const [[beforeCount]]=await db.query("SELECT COUNT(*) count FROM notifications WHERE type='enrollment'");
  await notification.reconcile(1);const [[afterCount]]=await db.query("SELECT COUNT(*) count FROM notifications WHERE type='enrollment'");assert.equal(afterCount.count,beforeCount.count);
  const [[logs]]=await db.query("SELECT COUNT(*) count FROM activity_logs WHERE action LIKE 'enrollment_%'");assert.ok(logs.count>10);
});
test('API authorization, filtering and pagination cannot bypass restrictions',async() => {
  assert.equal((await api('/api/head/enrollment',undefined,null,'GET')).status,401);
  assert.equal((await api('/api/head/enrollment',undefined,(await login()).body.data.token,'GET')).status,403);
  const list=await api('/api/head/enrollment?pageSize=5&status=pending',undefined,identity(1),'GET');assert.equal(list.status,200);assert.ok(list.body.data.items.length<=5);
  assert.equal((await api('/protected',undefined,identity(1),'GET')).status,200,'Department Heads are not subject to student enrollment');
});
test('wrong department is denied at login after both departments enable checks',async() => {
  await management.addStudent(1,{batch_id:secondId,first_name:'Wrong',last_name:'Department',email:'wrong@evsu.edu.ph'});
  const registered=await api('/api/auth/register',{first_name:'Wrong',last_name:'Department',email:'wrong@evsu.edu.ph',password:'Password123!',department_id:2,program_id:2});
  await verify(registered.body.data.user.id);await management.enforcement(2,{enabled:true});
  assert.equal((await login('wrong@evsu.edu.ph')).body.code,'ENROLLMENT_PENDING');
  assert.equal((await management.list(1,{search:'wrong@'})).items[0].review,true);
});
test('administrator-created students obey email verification and enrollment gates',async() => {
  const [adminUser]=await db.execute("INSERT INTO users(first_name,last_name,email,password_hash,role,email_verified_at) VALUES('Test','Admin','admin@evsu.edu.ph','unused','admin',UTC_TIMESTAMP())");
  const result=await require('../src/services/adminUserService').save(adminUser.insertId,undefined,{firstName:'Manual',lastName:'Student',email:'manual@evsu.edu.ph',role:'student',status:'Active',departmentId:'1',programId:'1',password:'Password123!'});
  assert.equal((await login('manual@evsu.edu.ph')).body.code,'EMAIL_NOT_VERIFIED');await verify(Number(result.id));
  assert.equal((await login('manual@evsu.edu.ph')).body.code,'ENROLLMENT_PENDING');
  await management.addStudent(1,{batch_id:secondId,first_name:'Manual',last_name:'Student',email:'manual@evsu.edu.ph'});
  assert.equal((await login('manual@evsu.edu.ph')).status,200);
});
test('expiration reminders are emitted once inside the seven-day warning window',async() => {
  const end=new Date(Date.now()+5*86400000).toISOString().slice(0,10);
  await management.importBatch(1,{...batchInput([{first_name:'Soon',last_name:'Expires',email:'soon@evsu.edu.ph'}]),expiration_date:end});
  const result=await api('/api/auth/register',{first_name:'Soon',last_name:'Expires',email:'soon@evsu.edu.ph',password:'Password123!',department_id:1,program_id:1});await verify(result.body.data.user.id);
  await notification.reconcile(1);await notification.reconcile(1);
  const [[count]]=await db.execute("SELECT COUNT(*) count FROM notifications WHERE user_id=? AND title='Enrollment approaching expiration'",[result.body.data.user.id]);assert.equal(count.count,1);
});
test('failed enrollment emails remain queued and retry without duplicate in-app notices',async() => {
  await notification.deliverPending(1);
  const [notice]=await db.execute("INSERT INTO notifications(user_id,title,message,type) VALUES(?,'Enrollment retry test','Delivery must retry','enrollment')",[studentId]);
  email.sendOrLog=async() => {throw new Error('Temporary provider outage');};
  await notification.deliverPending(1);
  const [[pending]]=await db.execute('SELECT enrollment_emailed_at FROM notifications WHERE id=?',[notice.insertId]);assert.equal(pending.enrollment_emailed_at,null);
  let sends=0;email.sendOrLog=async() => {sends++;};await notification.deliverPending(1);await notification.deliverPending(1);assert.equal(sends,1);
  email.sendOrLog=async mail => {delivered.push(mail);};
});
