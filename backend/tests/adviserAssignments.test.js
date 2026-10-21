const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const express = require('express');
const jwt = require('jsonwebtoken');
require('dotenv').config({ quiet: true });
const sourcePool = require('../src/db/database');
const database = 'rrms_assignment_test_' + crypto.randomBytes(8).toString('hex');
let admin, pool, server, base, created = false, code11, code12, request1, request2, manuscriptId, uploads = 0, deletes = 0;
const token = (id = 1, role = 'student') => jwt.sign({ id, role, email: 'fixture@example.invalid' }, process.env.JWT_SECRET, { expiresIn: '10m' });
async function request(path, method = 'GET', body, identity = token()) {
  const response = await fetch(base + path, { method, headers: { ...(identity ? { Authorization: 'Bearer ' + identity } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { response, body: await response.json() };
}
const root = '/api/adviser-assignments';
before(async () => {
  admin = await sourcePool.getConnection();
  const definitions = [];
  for (const name of ['departments','programs','users','manuscripts','manuscript_members','manuscript_versions','reviews','revision_requests','notifications','activity_logs','similarity_reports']) {
    const [rows] = await admin.query('SHOW CREATE TABLE ' + name); definitions.push(rows[0]['Create Table']);
  }
  await admin.query('CREATE DATABASE ' + database); created = true;
  await admin.query('USE ' + database);
  for (const definition of definitions) await admin.query(definition);
  await require('../scripts/migrateAdviserAssignments')(admin);
  await require('../scripts/migrateAdviserAssignments')(admin); // Idempotence.
  await require('../scripts/migratePresence')(admin);
  await require('../scripts/migrateDuplicateManuscripts')(admin);
  await admin.query("INSERT INTO departments(id,name) VALUES (1,'Engineering'),(2,'Other Department')");
  await admin.query("INSERT INTO programs(id,department_id,name,code) VALUES (1,1,'Engineering A','EA'),(2,1,'Engineering B','EB'),(3,2,'Other Program','OTHER')");
  const accounts = [...Array.from({ length: 10 }, (_, i) => [i + 1, 'student', i === 9 ? 2 : 1, 1]),
    [11,'adviser',1,1],[12,'adviser',1,1],[13,'adviser',2,1],[21,'department_head',1,1],[22,'department_head',2,1],[31,'adviser',1,0],[32,'student',1,0],[40,'admin',null,1]];
  for (const [id, role, department, active] of accounts) await admin.execute("INSERT INTO users(id,first_name,last_name,email,password_hash,role,is_active,program_id,department_id) VALUES (?,'Fixture',?,?,'unused',?,?,?,?)",
    [id,'Account '+id,`assignment${id}@example.invalid`,role,active,department === 2 ? 3 : id % 2 === 0 ? 2 : 1,department]);
  pool = mysql.createPool({ host: process.env.DB_HOST, port: process.env.DB_PORT || 3306, user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database, connectionLimit: 8 });
  require.cache[require.resolve('../src/db/database')].exports = pool;
  require.cache[require.resolve('../src/services/r2Service')] = { id: require.resolve('../src/services/r2Service'), filename: require.resolve('../src/services/r2Service'), loaded: true,
    exports: { uploadPdf: async () => { uploads++; return 'https://storage.invalid/fixture.pdf'; }, deletePdf: async () => { deletes++; } } };
  process.env.JWT_SECRET = 'assignment-integration-tests-only';
  process.env.ADVISER_CODE_SECRET = 'assignment-encryption-tests-only';
  const app = express(); app.use(express.json());
  app.use(root, require('../src/routes/adviserAssignmentRoutes'));
  app.use('/api/presence', require('../src/routes/presenceRoutes'));
  app.use('/api/manuscripts', require('../src/routes/manuscriptRoutes'));
  app.use('/api/adviser', require('../src/routes/adviserReviewRoutes'));
  app.use('/api/notifications', require('../src/routes/notificationRoutes'));
  app.use((error, req, res, next) => res.status(500).json({ success: false, message: 'An internal server error occurred' }));
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (pool) await pool.end();
  // Only the isolated database created above is removed; source records are untouched.
  if (created && /^rrms_assignment_test_[a-f0-9]{16}$/.test(database)) await admin.query('DROP DATABASE ' + database);
  if (admin) admin.release(); await sourcePool.end();
});

test('private endpoints reject missing/invalid tokens, wrong roles, inactive accounts and cross-department heads', async () => {
  const endpoints = [[root+'/student','student',1], [root+'/adviser','adviser',11], [root+'/head','department_head',21]];
  for (const [path, role, id] of endpoints) {
    assert.equal((await request(path,'GET',undefined,null)).response.status,401);
    assert.equal((await request(path,'GET',undefined,'invalid')).response.status,401);
    for (const wrong of ['student','adviser','department_head','admin'].filter(item => item !== role)) assert.equal((await request(path,'GET',undefined,token(id,wrong))).response.status,403);
  }
  assert.equal((await request(root+'/adviser','GET',undefined,token(31,'adviser'))).response.status,403);
  assert.equal((await request(root+'/student','GET',undefined,token(32))).response.status,403);
  assert.equal((await request(root+'/head/students/10','GET',undefined,token(21,'department_head'))).response.status,403);
  const expired = jwt.sign({ id:1,role:'student',email:'fixture@example.invalid' },process.env.JWT_SECRET,{expiresIn:-1});
  assert.equal((await request(root+'/student','GET',undefined,expired)).response.status,401);
});

test('adviser creates one secure code, retrieves it privately, cannot generate for another identity', async () => {
  const generated = await request(root+'/adviser/code','POST',{ adviserId:12 },token(11,'adviser'));
  assert.equal(generated.response.status,201); code11 = generated.body.data.code;
  assert.match(code11,/^ADV-[A-F0-9]{16}$/);
  const [stored] = await pool.query('SELECT adviser_id,code_hash,encrypted_code FROM adviser_join_codes');
  assert.equal(stored.length,1); assert.equal(stored[0].adviser_id,11);
  assert(!stored[0].encrypted_code.includes(code11)); assert.equal(stored[0].code_hash.length,64);
  const current = await request(root+'/adviser','GET',undefined,token(11,'adviser'));
  assert.equal(current.body.data.code.code,code11); assert.equal(current.response.headers.get('cache-control'),'no-store');
  assert.equal((await request(root+'/adviser','GET',undefined,token(12,'adviser'))).body.data.code,null);
  assert.equal((await request(root+'/adviser/code','POST',{},token(11,'adviser'))).response.status,409);
  for (const date of ['not-date','2026-02-30','2000-01-01']) assert.equal((await request(root+'/adviser/code','POST',{expiresOn:date},token(12,'adviser'))).response.status,400);
});

test('valid joining creates pending requests across programs and blocks duplicates and assignment before approval', async () => {
  for (const student of [1,2]) {
    const result = await request(root+'/student/requests','POST',{code:code11.toLowerCase(),adviserId:12,departmentId:2},token(student));
    assert.equal(result.response.status,201); assert.equal(result.body.data.status,'pending');
    assert.equal(result.body.data.assignment,null); assert.equal(result.body.data.canSubmit,false);
    assert.equal(result.body.data.request.adviser_id,11);
    if (student === 1) request1 = result.body.data.request.id; else request2 = result.body.data.request.id;
    assert.equal((await request(root+'/student/requests','POST',{code:code11},token(student))).response.status,409);
  }
  const pending = (await request(root+'/adviser','GET',undefined,token(11,'adviser'))).body.data.pendingRequests;
  assert.equal(pending.length,2); assert.equal(pending.find(item=>item.student_id===2).program_name,'Engineering B');
  const [notifications] = await pool.execute("SELECT COUNT(*) AS total FROM notifications WHERE title='New adviser join request'");
  assert.equal(notifications[0].total,2); // Duplicate requests produced no second notification.
});

test('invalid, expired, revoked and cross-department codes cannot be joined; regeneration invalidates old codes', async () => {
  assert.equal((await request(root+'/student/requests','POST',{code:'ADV-0000000000000000'},token(3))).response.status,400);
  assert.equal((await request(root+'/student/requests','POST',{code:'bad'},token(3))).response.status,400);
  const generated = await request(root+'/adviser/code','POST',{},token(12,'adviser'));
  const expiredCode = generated.body.data.code;
  await pool.execute('UPDATE adviser_join_codes SET expires_at=UTC_TIMESTAMP()-INTERVAL 1 DAY WHERE adviser_id=12');
  assert.equal((await request(root+'/student/requests','POST',{code:expiredCode},token(3))).response.status,400);
  code12 = (await request(root+'/adviser/code/regenerate','POST',{},token(12,'adviser'))).body.data.code;
  assert.notEqual(code12,expiredCode);
  const other = (await request(root+'/adviser/code','POST',{},token(13,'adviser'))).body.data.code;
  assert.equal((await request(root+'/student/requests','POST',{code:other},token(3))).response.status,403);
  assert.equal((await request(root+'/student/requests','POST',{code:code11},token(10))).response.status,403);
  const old = code11;
  code11 = (await request(root+'/adviser/code/regenerate','POST',{},token(11,'adviser'))).body.data.code;
  assert.equal((await request(root+'/student/requests','POST',{code:old},token(4))).response.status,400);
  assert.equal((await request(root+'/adviser/code','DELETE',undefined,token(13,'adviser'))).response.status,200);
  assert.equal((await request(root+'/student/requests','POST',{code:other},token(4))).response.status,400);
});

test('adviser approves/rejects only own requests; replay and simultaneous approvals cannot duplicate assignments', async () => {
  assert.equal((await request(`${root}/adviser/requests/${request1}/approve`,'POST',{},token(12,'adviser'))).response.status,404);
  const approved = await Promise.all([1,2].map(()=>request(`${root}/adviser/requests/${request1}/approve`,'POST',{},token(11,'adviser'))));
  assert.deepEqual(approved.map(item=>item.response.status).sort(),[200,409]);
  const [assignments] = await pool.execute('SELECT * FROM student_adviser_assignments WHERE student_id=1 AND ended_at IS NULL');
  assert.equal(assignments.length,1); assert.equal(assignments[0].adviser_id,11);
  const [notifications] = await pool.execute("SELECT COUNT(*) AS total FROM notifications WHERE user_id=1 AND title='Adviser request approved'");
  assert.equal(notifications[0].total,1);
  const status = (await request(root+'/student')).body.data;
  assert.equal(status.status,'assigned'); assert.equal(status.canSubmit,true);
  const rejected = await request(`${root}/adviser/requests/${request2}/reject`,'POST',{},token(11,'adviser'));
  assert.equal(rejected.response.status,200);
  assert.equal((await request(root+'/student','GET',undefined,token(2))).body.data.status,'rejected');
  assert.equal((await request(root+'/student/requests','POST',{code:code12},token(2))).response.status,201);
  assert.equal((await request(root+'/student/requests','POST',{code:code12})).response.status,409);
});

const toastClaim = (identity = token()) => request('/api/notifications/adviser-assignment-toast/claim','POST',undefined,identity);
async function showAssignmentToast(expectedTitle) {
  // Simultaneous logins on two devices: only one may receive the toast.
  const claims = (await Promise.all([toastClaim(),toastClaim()])).map(item=>item.body.data);
  const shown = claims.filter(Boolean);
  assert.equal(shown.length,1); assert.equal(shown[0].title,expectedTitle); assert.equal(shown[0].department,'Engineering');
  assert.equal((await request(`/api/notifications/${shown[0].id}/displayed`,'PATCH',{claimToken:crypto.randomUUID()})).response.status,404);
  assert.equal((await request(`/api/notifications/${shown[0].id}/displayed`,'PATCH',{claimToken:'invalid'})).response.status,400);
  const displayed = await request(`/api/notifications/${shown[0].id}/displayed`,'PATCH',{claimToken:shown[0].claimToken});
  assert.equal(displayed.response.status,200); assert.equal(displayed.body.data.updated,1);
  const [rows] = await pool.execute('SELECT is_read,displayed_at FROM notifications WHERE id=?',[shown[0].id]);
  assert.equal(rows[0].is_read,0); assert.notEqual(rows[0].displayed_at,null); // Showing the toast does not read the notice.
  // Later logins, refreshes and other browsers find nothing left to show.
  assert.equal((await toastClaim()).body.data,null);
}
test('adviser assignment toast is offered once per assignment, across devices, without marking it read', async () => {
  assert.equal((await toastClaim(token(11,'adviser'))).response.status,403);
  await showAssignmentToast('Fixture Account 11 Assigned');
});

async function manuscript(studentId, authorIds, adviserId, title = "Assignment workflow manuscript") {
  const form = new FormData();
  form.append('title',title); form.append('authorIds',JSON.stringify(authorIds));
  if (adviserId) form.append('adviserId',String(adviserId));
  form.append('pdf',new Blob(['%PDF-1.7 '+title],{type:'application/pdf'}),'fixture.pdf');
  const response = await fetch(base+'/api/manuscripts',{method:'POST',headers:{Authorization:'Bearer '+token(studentId)},body:form});
  return { response, body:await response.json() };
}
test('submission requires approval, ignores supplied adviser identity, preserves academic ownership, rejects conflicting coauthors', async () => {
  assert.equal((await manuscript(4,[4],11)).response.status,409);
  assert.equal((await manuscript(2,[2],11)).response.status,409); // Still pending.
  assert.equal(uploads, 0); // Unapproved submissions never reach object storage.
  const result = await manuscript(1,[1,4],13); // Coauthor has no assignment; manually supplied adviser ignored.
  assert.equal(result.response.status,201); manuscriptId = result.body.data.manuscriptId;
  const [rows] = await pool.execute('SELECT student_id,adviser_id,status FROM manuscripts WHERE id=?',[manuscriptId]);
  assert.deepEqual(rows[0],{student_id:1,adviser_id:11,status:'under_adviser_review'});
  const request3 = await request(root+'/student/requests','POST',{code:code12},token(3));
  assert.equal((await request(`${root}/adviser/requests/${request3.body.data.request.id}/approve`,'POST',{},token(12,'adviser'))).response.status,200);
  assert.equal((await manuscript(1,[1,3],11)).response.status,409);
  assert.equal(deletes, 0); // Invalid authors are rejected before any object is uploaded.
  const options = (await request('/api/manuscripts/options')).body.data;
  assert.equal(options.adviserAssignment.assignment.adviser_id,11);
  assert.equal(options.student.department_id,1);
  const assigned = (await request('/api/adviser/advisees','GET',undefined,token(12,'adviser'))).body.data.students;
  assert(assigned.some(student=>student.id===3 && student.is_assigned && student.manuscripts.length===0));
  const dashboard = (await request('/api/adviser/dashboard','GET',undefined,token(12,'adviser'))).body.data;
  assert.equal(dashboard.summary.assignedStudents, 1); // Counts the assignment even before a manuscript exists.
});

test('head reassignment requires exact active-manuscript acknowledgment and records history without changing review assignments', async () => {
  await pool.execute("INSERT INTO reviews(manuscript_version_id,reviewer_id,reviewer_role,decision,remarks) SELECT id,11,'adviser','revision_required','Keep original history' FROM manuscript_versions WHERE manuscript_id=?",[manuscriptId]);
  const [beforeReviews] = await pool.query('SELECT * FROM reviews');
  const [beforeVersions] = await pool.query('SELECT * FROM manuscript_versions');
  const detail = (await request(`${root}/head/students/1`,'GET',undefined,token(21,'department_head'))).body.data;
  const input = {adviserId:12,expectedAssignmentId:detail.assignment.id,reason:'Department approved a new future adviser.'};
  assert.equal((await request(`${root}/head/students/1`,'PUT',input,token(22,'department_head'))).response.status,403);
  assert.equal((await request(`${root}/head/students/1`,'PUT',{...input,adviserId:13},token(21,'department_head'))).response.status,403);
  const blocked = await request(`${root}/head/students/1`,'PUT',input,token(21,'department_head'));
  assert.equal(blocked.response.status,409); assert.equal(blocked.body.data.activeManuscripts.length,1);
  assert.equal((await request(`${root}/head/students/1`,'PUT',{...input,reviewHandling:'retain-existing',acknowledgedManuscriptIds:[]},token(21,'department_head'))).response.status,409);
  const changed = await request(`${root}/head/students/1`,'PUT',{...input,reviewHandling:'retain-existing',acknowledgedManuscriptIds:[manuscriptId]},token(21,'department_head'));
  assert.equal(changed.response.status,200); assert.equal(changed.body.data.assignment.adviser_id,12);
  assert.equal((await request(`${root}/head/students/1`,'PUT',input,token(21,'department_head'))).response.status,409);
  const [rows] = await pool.execute('SELECT adviser_id,status FROM manuscripts WHERE id=?',[manuscriptId]);
  assert.deepEqual(rows[0],{adviser_id:11,status:'under_adviser_review'});
  assert.deepEqual((await pool.query('SELECT * FROM reviews'))[0],beforeReviews);
  assert.deepEqual((await pool.query('SELECT * FROM manuscript_versions'))[0],beforeVersions);
  const [logs] = await pool.execute("SELECT description FROM activity_logs WHERE action='adviser_assignment_changed'");
  assert.equal(JSON.parse(logs[0].description).reason,input.reason);
  const future = await manuscript(1,[1],11,"Fresh research after adviser reassignment");
  assert.equal(future.response.status,201);
  assert.equal((await pool.execute('SELECT adviser_id FROM manuscripts WHERE id=?',[future.body.data.manuscriptId]))[0][0].adviser_id,12);
  await showAssignmentToast('Fixture Account 12 Assigned'); // A new adviser earns one new toast.
});

test('adviser online status follows heartbeats and sign-out without touching is_active', async () => {
  const assignment = async () => (await request(root+'/student')).body.data.assignment;
  const adviserId = (await assignment()).adviser_id, adviser = token(adviserId,'adviser');
  assert.equal((await assignment()).adviser_online, false); // Never signed in through the app.
  assert.equal((await request('/api/presence/heartbeat','POST',{},adviser)).response.status,200);
  assert.equal((await assignment()).adviser_online, true);
  await pool.execute('UPDATE user_presence_sessions SET last_seen_at = UTC_TIMESTAMP() - INTERVAL 3 MINUTE WHERE user_id = ?', [adviserId]);
  assert.equal((await assignment()).adviser_online, false); // Closed without signing out: lapses after the window.
  await request('/api/presence/heartbeat','POST',{},adviser);
  assert.equal((await request('/api/presence/offline','POST',{},adviser)).response.status,200);
  assert.equal((await assignment()).adviser_online, false);
  const [[row]] = await pool.execute('SELECT is_active FROM users WHERE id = ?', [adviserId]);
  assert.equal(Number(row.is_active), 1); // Sign-out never disables the account.
  assert.equal((await request('/api/presence/heartbeat','POST',{},null)).response.status,401);
});

test('head can remove assignments and resolve pending students; database uniqueness protects active and pending records', async () => {
  const detail = (await request(`${root}/head/students/3`,'GET',undefined,token(21,'department_head'))).body.data;
  const removed = await request(`${root}/head/students/3`,'PUT',{adviserId:null,expectedAssignmentId:detail.assignment.id,reason:'Approved removal of research assignment.'},token(21,'department_head'));
  assert.equal(removed.response.status,200); assert.equal(removed.body.data.assignment,null);
  const resolved = await request(`${root}/head/students/2`,'PUT',{adviserId:11,expectedAssignmentId:null,reason:'Department directly approved assignment.'},token(21,'department_head'));
  assert.equal(resolved.response.status,200);
  assert.equal(resolved.body.data.request.status,'cancelled');
  await assert.rejects(pool.execute('INSERT INTO student_adviser_assignments(student_id,adviser_id,assigned_by) VALUES (1,11,21)'),error=>error.code==='ER_DUP_ENTRY');
  await request(root+'/student/requests','POST',{code:code11},token(5));
  await assert.rejects(pool.execute('INSERT INTO adviser_join_requests(student_id,adviser_id) VALUES (5,12)'),error=>error.code==='ER_DUP_ENTRY');
  const head = (await request(root+'/head','GET',undefined,token(21,'department_head'))).body.data;
  assert(head.advisers.every(adviser=>adviser.id!==13)); assert(!head.students.some(student=>student.id===10));
});

test('simultaneous student joins create only one pending request and rate limiting counts unsuccessful validations', async () => {
  const joined = await Promise.all([1,2].map(()=>request(root+'/student/requests','POST',{code:code11},token(6))));
  assert.deepEqual(joined.map(item=>item.response.status).sort(),[201,409]);
  for (let i=0;i<10;i++) assert.equal((await request(root+'/student/requests','POST',{code:'invalid'},token(9))).response.status,400);
  const throttled = await request(root+'/student/requests','POST',{code:code11},token(9));
  assert.equal(throttled.response.status,429); assert.equal(throttled.response.headers.get('retry-after'),'600');
  await pool.execute('UPDATE adviser_join_rate_limits SET window_started_at=UTC_TIMESTAMP()-INTERVAL 11 MINUTE WHERE user_id=9');
  assert.equal((await request(root+'/student/requests','POST',{code:code11},token(9))).response.status,201);
  const [logs] = await pool.query('SELECT description FROM activity_logs');
  assert(!JSON.stringify(logs).includes(code11));
});

test('database errors are sanitized and notifications are available through existing notification endpoints', async () => {
  const original = pool.execute;
  pool.execute = async () => { throw new Error('fixture database credentials'); };
  try {
    const result = await request(root+'/adviser','GET',undefined,token(11,'adviser'));
    assert.equal(result.response.status,500); assert(!JSON.stringify(result.body).includes('credentials'));
  } finally { pool.execute = original; }
  const notices = await request('/api/notifications?state=all&page=1&pageSize=50');
  assert.equal(notices.response.status,200);
  assert(notices.body.data.items.some(item=>item.title==='Adviser request approved'));
});


test('student academic staff presence exposes only active heads in the student department', async () => {
  const detail = async () => (await request(root+'/student')).body.data;
  let data = await detail();
  assert.deepEqual(data.department_heads.map(head => head.id), [21]);
  assert.equal(data.department_heads[0].online, false);
  await request('/api/presence/heartbeat','POST',{},token(21,'department_head'));
  await request('/api/presence/heartbeat','POST',{},token(22,'department_head'));
  data = await detail();
  assert.deepEqual(data.department_heads, [{ id:21, name:'Fixture Account 21', online:true }]);
  await request('/api/presence/offline','POST',{},token(21,'department_head'));
  assert.equal((await detail()).department_heads[0].online,false);
  await pool.execute('UPDATE users SET is_active=0 WHERE id=21');
  try { assert.deepEqual((await detail()).department_heads,[]); }
  finally { await pool.execute('UPDATE users SET is_active=1 WHERE id=21'); }
});
