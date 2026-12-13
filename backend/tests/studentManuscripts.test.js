const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Readable } = require('node:stream');
require('dotenv').config({ quiet: true });
const pool = require('../src/db/database');
const { parseListQuery } = require('../src/validators/studentManuscriptValidation');
let connection, server, base, service, reads = 0;
const testDatabase = "rrms_student_test_" + require("node:crypto").randomBytes(8).toString("hex");
let databaseCreated = false;
const token = (id = 1, role = 'student') => jwt.sign({ id, role, email: 'test@example.invalid' }, process.env.JWT_SECRET, { expiresIn: '5m' });
async function request(path, options = {}, identity = token()) {
  const response = await fetch(base + path, { ...options, headers: { ...(identity ? { Authorization: 'Bearer ' + identity } : {}), ...options.headers } });
  return { response, body: await response.json() };
}
before(async () => {
  connection = await pool.getConnection();
  // Copy table definitions into a uniquely named disposable database; never modify source records.
  const definitions = [];
  for (const table of ['departments', 'programs', 'users', 'manuscripts', 'manuscript_members', 'manuscript_versions', 'reviews', 'revision_requests', 'notifications', 'activity_logs', 'similarity_reports']) {
    const [rows] = await connection.query('SHOW CREATE TABLE ' + table);
    definitions.push(rows[0]['Create Table']);
  }
  await connection.query('CREATE DATABASE ' + testDatabase);
  databaseCreated = true;
  await connection.query('USE ' + testDatabase);
  for (const definition of definitions) await connection.query(definition);
  await require('../scripts/migrateAdviserAssignments')(connection);
  await require("../scripts/migrateDuplicateManuscripts")(connection);
  await connection.query("INSERT INTO departments (id,name) VALUES (1,'Test Department')");
  await connection.query("INSERT INTO programs (id,department_id,name,code) VALUES (1,1,'Test Program','TEST')");
  for (const [id, role, active] of [[1,'student',1],[2,'student',1],[3,'student',1],[4,'student',1],[5,'adviser',1],[6,'department_head',1],[7,'student',0],[8,'admin',1]]) {
    await connection.execute('INSERT INTO users (id,first_name,last_name,email,password_hash,role,is_active,program_id,department_id) VALUES (?,?,?,?,?,?,?,?,?)',
      [id,'Test','User ' + id,'user' + id + '@example.invalid','unused',role,active,1,1]);
  }
  await connection.query('INSERT INTO student_adviser_assignments(student_id,adviser_id,assigned_by) VALUES (1,5,5),(2,5,5),(3,5,5),(4,5,5)');
  const fixtures = [
    [101,1,'Alpha draft','draft'], [102,2,'Shared review','under_adviser_review'],
    [103,1,'Adviser changes','revision_required'], [104,1,'Head changes','department_head_revision_required'],
    [105,1,'Approved study','approved'], [106,2,'Archived study','archived'],
    [107,3,'Private third student','under_adviser_review'], [108,1,'100%_literal draft','draft'],
  ];
  for (const [id, student, title, status] of fixtures) {
    await connection.execute('INSERT INTO manuscripts (id,student_id,adviser_id,title,status,current_version,submitted_at) VALUES (?,?,?,?,?,1,?)',
      [id,student,5,title,status,status === 'draft' ? null : '2026-10-01 10:00:00']);
    if (id !== 108) await connection.execute("INSERT INTO manuscript_versions (id,manuscript_id,version_number,file_name,file_url,uploaded_by,status) VALUES (?,?,1,'saved.pdf','https://storage.invalid/saved.pdf',?,'submitted')", [id,id,student]);
  }
  await connection.query('INSERT INTO manuscript_members (manuscript_id,student_id,is_lead) VALUES (101,1,1),(101,2,0),(102,1,0),(106,1,0)');
  await connection.query("INSERT INTO revision_requests (id,manuscript_id,manuscript_version_id,requested_by,reviewer_role,remarks,due_date) VALUES (1,103,103,5,'adviser','Clarify methods','2026-10-30'),(2,104,104,6,'department_head','Explain impact','2026-11-01')");
  await connection.query("INSERT INTO reviews (manuscript_version_id,reviewer_id,reviewer_role,decision,remarks,reviewed_at) VALUES (103,5,'adviser','revision_required','Clarify methods',NOW())");
  await connection.query("INSERT INTO notifications (user_id,manuscript_id,title,message) VALUES (1,103,'Changes requested','Clarify methods'),(3,107,'Private notification','Do not expose'),(1,NULL,'Account update','Personal update'),(1,107,'Stale access','No longer authorized')");
  await connection.query("INSERT INTO activity_logs (user_id,manuscript_id,action,description) VALUES (5,103,'revision_requested','Recorded adviser changes'),(5,107,'revision_requested','Private activity')");
  const proxy = {
    execute: (...args) => connection.execute(...args),
    getConnection: async () => ({
      execute: (...args) => connection.execute(...args),
      query: (...args) => connection.query(...args),
      beginTransaction: () => connection.beginTransaction(),
      commit: () => connection.commit(), rollback: () => connection.rollback(), release() {},
    }),
  };
  require.cache[require.resolve('../src/db/database')].exports = proxy;
  require.cache[require.resolve('../src/services/r2Service')] = { id: require.resolve('../src/services/r2Service'), filename: require.resolve('../src/services/r2Service'), loaded: true,
    exports: { getPdfObject: async () => { reads++; return { Body: Readable.from(['%PDF-test']) }; }, uploadPdf: async () => 'https://storage.invalid/new.pdf' } };
  service = require('../src/services/studentManuscriptService');
  process.env.JWT_SECRET = 'student-integration-test-secret-only';
  const app = express();
  app.use(express.json());
  app.use('/api/manuscripts', require('../src/routes/manuscriptRoutes'));
  app.use('/api/adviser', require('../src/routes/adviserReviewRoutes'));
  app.use('/api/head', require('../src/routes/headWorkspaceRoutes'));
  app.use((error, req, res, next) => res.status(500).json({ success: false, message: 'An internal server error occurred' }));
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (databaseCreated && /^rrms_student_test_[a-f0-9]{16}$/.test(testDatabase)) await connection.query("DROP DATABASE " + testDatabase);
  if (connection) connection.release();
  await pool.end();
});
test('query validation rejects malformed and unsafe parameters', () => {
  assert.equal(parseListQuery({}).pageSize, 10);
  for (const query of [{ page: '0' }, { page: '1.5' }, { pageSize: '51' }, { status: 'constructor' }, { sort: 'DROP TABLE' }, { search: ['x'] }, { search: 'x'.repeat(201) }]) {
    assert.throws(() => parseListQuery(query), error => error.statusCode === 400);
  }
});
test('private endpoints reject missing, invalid, expired and wrong-role tokens', async () => {
  for (const path of ['/api/manuscripts', '/api/manuscripts/dashboard', '/api/manuscripts/101', '/api/manuscripts/101/file']) {
    assert.equal((await request(path, {}, null)).response.status, 401);
    assert.equal((await request(path, {}, 'invalid')).response.status, 401);
    for (const role of ['adviser','department_head','admin']) assert.equal((await request(path, {}, token(5,role))).response.status, 403);
  }
  const expired = jwt.sign({ id: 1, role: 'student', email: 'test@example.invalid' }, process.env.JWT_SECRET, { expiresIn: -1 });
  assert.equal((await request('/api/manuscripts', {}, expired)).response.status, 401);
  assert.equal((await request('/api/manuscripts', {}, token(7))).response.status, 403);
});
test('ownership and memberships share one deduplicated dataset and matching statistics', async () => {
  const listing = (await request('/api/manuscripts?pageSize=50&sort=title')).body.data;
  assert.equal(listing.pagination.total, 7);
  assert.equal(listing.items.filter(item => item.id === 101).length, 1);
  assert(listing.items.some(item => item.id === 102));
  assert(!listing.items.some(item => item.id === 107));
  const suppliedIdentity = (await request('/api/manuscripts?studentId=3')).body.data;
  assert.equal(suppliedIdentity.pagination.total, 7);
  assert(!suppliedIdentity.items.some(item => item.id === 107));
  const dashboard = (await request('/api/manuscripts/dashboard')).body.data;
  assert.deepEqual(dashboard.summary, { total: 7, submitted: 5, drafts: 2, pendingReviews: 1, requiringRevision: 2, approved: 1, archived: 1, rejected: 0 });
  assert.equal(dashboard.summary.total, listing.pagination.total);
  assert(dashboard.requiredActions.some(item => item.remarks === 'Clarify methods'));
  assert(dashboard.requiredActions.some(item => item.reviewer_role === 'department_head'));
  assert(!dashboard.updates.some(item => item.manuscript_id === 107));
  assert(dashboard.updates.some(item => item.title === 'Account update'));
});
test('search is literal, filters share status groups, sorting and pagination operate in SQL', async () => {
  assert.equal((await request('/api/manuscripts?search=100%25_literal')).body.data.pagination.total, 1);
  assert.equal((await request('/api/manuscripts?status=review')).body.data.pagination.total, 1);
  assert.equal((await request('/api/manuscripts?status=revision')).body.data.pagination.total, 2);
  const first = (await request('/api/manuscripts?sort=title&pageSize=2&page=1')).body.data;
  const second = (await request('/api/manuscripts?sort=title&pageSize=2&page=2')).body.data;
  assert.equal(first.items.length, 2);
  assert(!second.items.some(item => first.items.some(other => other.id === item.id)));
  assert.equal((await request('/api/manuscripts?page=999&pageSize=2')).body.data.pagination.page, 4);
  for (const query of ['status=invalid','page=-1','sort=unknown','pageSize=999']) assert.equal((await request('/api/manuscripts?' + query)).response.status, 400);
});
test('detail and PDF access block other students before querying feedback or storage', async () => {
  assert.equal((await request('/api/manuscripts/107')).response.status, 404);
  assert.equal((await request('/api/manuscripts/not-a-number')).response.status, 400);
  const beforeReads = reads;
  assert.equal((await request('/api/manuscripts/107/file')).response.status, 404);
  assert.equal(reads, beforeReads);
  const shared = (await request('/api/manuscripts/102')).body.data;
  assert.equal(shared.permissions.canEditDraft, false);
  const detail = (await request('/api/manuscripts/103')).body.data;
  assert.equal(detail.revisions[0].remarks, 'Clarify methods');
  assert.equal(detail.reviews[0].decision, 'revision_required');
  assert.equal(detail.versions[0].version_number, 1);
  assert(!JSON.stringify(detail).includes('file_url'));
  const pdf = await fetch(base + '/api/manuscripts/102/file', { headers: { Authorization: 'Bearer ' + token() } });
  assert.equal(pdf.status, 200);
  assert.equal(await pdf.text(), '%PDF-test');
});
test('empty accounts and permissions use actual rows', async () => {
  assert.equal((await request('/api/manuscripts', {}, token(4))).body.data.items.length, 0);
  const dashboard = (await request('/api/manuscripts/dashboard', {}, token(4))).body.data;
  assert.equal(dashboard.summary.total, 0);
  assert.equal(dashboard.requiredActions.length, 0);
  assert.equal(dashboard.updates.length, 0);
  const sharedDraft = (await request('/api/manuscripts/101', {}, token(2))).body.data;
  assert.equal(sharedDraft.permissions.canEditDraft, false);
  assert.equal((await request('/api/manuscripts/101')).body.data.permissions.canEditDraft, true);
});
test('existing draft endpoints enforce owner and current status, preserve PDF, refresh aggregates', async () => {
  const body = { manuscriptId: 101, title: 'Updated draft', authorIds: [1,2], programId: 1, departmentId: 1, adviserId: 5 };
  const options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  assert.equal((await request('/api/manuscripts/drafts', { ...options, body: JSON.stringify({ ...body, authorIds: [2,1] }) }, token(2))).response.status, 404);
  assert.equal((await request('/api/manuscripts/drafts', { ...options, body: JSON.stringify({ ...body, manuscriptId: 105 }) })).response.status, 404);
  assert.equal((await request('/api/manuscripts/drafts', options)).response.status, 200);
  assert.equal((await request('/api/manuscripts/101')).body.data.title, 'Updated draft');
  assert.equal((await request('/api/manuscripts', options)).response.status, 200);
  const detail = (await request('/api/manuscripts/101')).body.data;
  assert.equal(detail.status, 'under_adviser_review');
  assert.equal(detail.versions.length, 1);
  assert.equal(detail.file_name, 'saved.pdf');
  assert.equal(detail.permissions.canEditDraft, false);
  const dashboard = (await request('/api/manuscripts/dashboard')).body.data;
  assert.equal(dashboard.summary.drafts, 1);
  assert.equal(dashboard.summary.pendingReviews, 2);
  assert.equal(dashboard.summary.total, 7);
  assert.equal((await request('/api/manuscripts', { ...options, body: JSON.stringify({ ...body, manuscriptId: 108 }) })).response.status, 400);
  const [rows] = await connection.execute('SELECT status FROM manuscripts WHERE id = 108');
  assert.equal(rows[0].status, 'draft');
});
test('existing adviser read workflow still loads its assigned queue', async () => {
  const result = await request('/api/adviser/manuscripts', {}, token(5,'adviser'));
  assert.equal(result.response.status, 200);
  assert(result.body.data.some(item => item.id === 102));
});
test('new drafts and multipart submissions use existing endpoints and update the same dataset', async () => {
  const draft = await request('/api/manuscripts/drafts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'New database draft', authorIds: [1], programId: 1, departmentId: 1, adviserId: 5 }),
  });
  assert.equal(draft.response.status, 201);
  const id = draft.body.data.manuscriptId;
  assert.equal((await request('/api/manuscripts/' + id)).body.data.status, 'draft');
  const form = new FormData();
  for (const [key, value] of Object.entries({ manuscriptId: String(id), title: 'Submitted database draft', authorIds: '[1]', programId: '1', departmentId: '1', adviserId: '5' })) form.append(key, value);
  form.append('pdf', new Blob(['%PDF-test'], { type: 'application/pdf' }), 'new.pdf');
  const result = await request('/api/manuscripts', { method: 'POST', body: form });
  assert.equal(result.response.status, 200);
  assert.equal(result.body.data.manuscriptId, id);
  const detail = (await request('/api/manuscripts/' + id)).body.data;
  assert.equal(detail.status, 'under_adviser_review');
  assert.equal(detail.versions.length, 1);
  const dashboard = (await request('/api/manuscripts/dashboard')).body.data;
  assert.equal(dashboard.summary.total, 8);
  assert.equal(dashboard.summary.pendingReviews, 3);
  assert.equal(dashboard.summary.total, (await request('/api/manuscripts')).body.data.pagination.total);
});
test('actual frontend service reads authenticated dashboard, list and details end to end', async () => {
  const fs = require('node:fs');
  const ts = require('../../client/node_modules/typescript');
  const oldExtension = require.extensions['.ts'];
  const originalFetch = global.fetch;
  require.extensions['.ts'] = (module, filename) => {
    module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText, filename);
  };
  global.fetch = (url, options) => originalFetch(String(url).replace('http://localhost:5000', base), options);
  try {
    const api = require('../../client/src/services/manuscriptService.ts');
    const dashboard = await api.getStudentDashboard(token());
    const listing = await api.getStudentManuscripts(token(), { search: '', status: 'all', sort: 'updated', page: 1, pageSize: 50 });
    assert.equal(dashboard.summary.total, listing.pagination.total);
    const detail = await api.getStudentManuscript(token(), '103');
    assert.equal(detail.title, 'Adviser changes');
    assert.equal(detail.revisions[0].due_date, '2026-10-30');
  } finally {
    global.fetch = originalFetch;
    if (oldExtension) require.extensions['.ts'] = oldExtension;
    else delete require.extensions['.ts'];
  }
});
test('unexpected database errors reach the error handler without exposing database details', async () => {
  const previous = service.dashboard;
  service.dashboard = async () => { throw new Error('private database details'); };
  try {
    const result = await request('/api/manuscripts/dashboard');
    assert.equal(result.response.status, 500);
    assert(!JSON.stringify(result.body).includes('private database'));
  } finally { service.dashboard = previous; }
});


test('adviser dashboard counts actual scoped requests, distinct approvals and assigned authors', async () => {
  for (const [id, active] of [[9,1],[10,1],[11,0]]) {
    await connection.execute("INSERT INTO users (id,first_name,last_name,email,password_hash,role,is_active) VALUES (?,'Dashboard','Adviser',?,'unused','adviser',?)", [id,'adviser' + id + '@example.invalid',active]);
  }
  for (const [id, status, adviser] of [[201,'under_adviser_review',9],[202,'revision_required',9],[203,'under_department_head_review',9],[204,'archived',9],[205,'under_adviser_review',5]]) {
    await connection.execute("INSERT INTO manuscripts (id,student_id,adviser_id,title,status,current_version,submitted_at) VALUES (?,4,?,?,?,2,'2026-10-01 10:00:00')", [id,adviser,'Dashboard manuscript ' + id,status]);
    for (const number of [1,2]) await connection.execute("INSERT INTO manuscript_versions (id,manuscript_id,version_number,file_name,file_url,uploaded_by,status,created_at) VALUES (?,?,?,'test.pdf','https://storage.invalid/test.pdf',4,'submitted',?)", [id * 10 + number,id,number,number === 1 ? '2026-10-01 10:00:00' : '2026-10-09 10:00:00']);
  }
  await connection.query('INSERT INTO manuscript_members (manuscript_id,student_id,is_lead) VALUES (201,4,1),(201,2,0),(202,2,0),(203,3,0),(204,7,0)');
  for (const [manuscript, requestedBy, role, state] of [[202,9,'adviser','pending'],[202,9,'adviser','overdue'],[202,9,'adviser','resolved'],[202,5,'adviser','pending'],[202,6,'department_head','pending'],[205,9,'adviser','pending']]) {
    await connection.execute("INSERT INTO revision_requests (manuscript_id,manuscript_version_id,requested_by,reviewer_role,remarks,status,due_date) VALUES (?,?,?,?,'Actual request',?,'2026-12-01')", [manuscript,manuscript * 10 + 2,requestedBy,role,state]);
  }
  for (const [version, reviewer] of [[2031,9],[2032,9],[2042,5]]) await connection.execute("INSERT INTO reviews (manuscript_version_id,reviewer_id,reviewer_role,decision,reviewed_at) VALUES (?,?,'adviser','approved',NOW())", [version,reviewer]);
  const result = await request('/api/adviser/dashboard?adviserId=5', {}, token(9,'adviser'));
  assert.equal(result.response.status, 200);
  assert.equal(result.response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(result.body.data.summary, { pendingReviews: 1, revisionRequests: 2, revisionManuscripts: 1, approvedManuscripts: 1, assignedStudents: 3 });
  assert.deepEqual(result.body.data.manuscripts.map(item => item.id), [201]);
  assert.equal(result.body.data.manuscripts[0].current_version, 2);
  assert.equal(result.body.data.manuscripts[0].review_date_kind, 'uploaded');
  assert.equal(result.body.data.manuscripts[0].review_date, result.body.data.manuscripts[0].version_created_at);
  assert.deepEqual(result.body.data.recentlyApproved.map(item => item.id), [204,203]);
  assert(result.body.data.recentlyApproved.every(item => item.approved_at));
  assert(result.body.data.recentActivity.length <= 3 && result.body.data.recentActivity.every(item => item.occurred_at));
  assert(!JSON.stringify(result.body.data).includes('file_url'));
  const queue = await request('/api/adviser/manuscripts', {}, token(9,'adviser'));
  assert.equal(result.body.data.summary.pendingReviews, queue.body.data.length);
  const empty = await request('/api/adviser/dashboard', {}, token(10,'adviser'));
  assert.deepEqual(empty.body.data.summary, { pendingReviews: 0, revisionRequests: 0, revisionManuscripts: 0, approvedManuscripts: 0, assignedStudents: 0 });
  assert.deepEqual(empty.body.data.manuscripts, []);
  assert.deepEqual(empty.body.data.recentlyApproved, []);
  assert.deepEqual(empty.body.data.recentActivity, []);
});

test('adviser dashboard protects identity and forwards database failures safely', async () => {
  assert.equal((await request('/api/adviser/dashboard', {}, null)).response.status, 401);
  assert.equal((await request('/api/adviser/dashboard', {}, 'invalid')).response.status, 401);
  for (const role of ['student','department_head','admin']) assert.equal((await request('/api/adviser/dashboard', {}, token(9,role))).response.status, 403);
  assert.equal((await request('/api/adviser/dashboard', {}, token(11,'adviser'))).response.status, 403);
  assert.equal((await request('/api/adviser/dashboard', {}, token(99999,'adviser'))).response.status, 403);
  const dashboardService = require('../src/services/adviserDashboardService');
  const original = dashboardService.dashboard;
  dashboardService.dashboard = async () => { throw new Error('private SQL details'); };
  try {
    const result = await request('/api/adviser/dashboard', {}, token(9,'adviser'));
    assert.equal(result.response.status, 500);
    assert(!JSON.stringify(result.body).includes('private SQL'));
  } finally { dashboardService.dashboard = original; }
});


test('adviser dashboard refresh reflects actual approvals and revision workflow transitions', async () => {
  for (const remarks of [42, null, 'a'.repeat(10001)]) {
    const invalid = await request('/api/adviser/manuscripts/201/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ remarks }),
    }, token(9,'adviser'));
    assert.equal(invalid.response.status, 400);
  }
  const approved = await request('/api/adviser/manuscripts/201/approve', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ remarks: '  Methodology is clear. Approved for department review.  ' }),
  }, token(9,'adviser'));
  assert.equal(approved.response.status, 200);
  const [approvalReviews] = await connection.query("SELECT remarks FROM reviews WHERE manuscript_version_id=2012 AND reviewer_id=9 AND decision='approved'");
  assert.equal(approvalReviews[0].remarks, 'Methodology is clear. Approved for department review.');
  let dashboard = (await request('/api/adviser/dashboard', {}, token(9,'adviser'))).body.data;
  assert.equal(dashboard.summary.pendingReviews, 0);
  assert.equal(dashboard.summary.approvedManuscripts, 2);
  assert.deepEqual(dashboard.manuscripts, []);
  await connection.query("INSERT INTO manuscripts (id,student_id,adviser_id,title,status,current_version,submitted_at) VALUES (206,4,9,'New review','under_adviser_review',1,NOW())");
  await connection.query("INSERT INTO manuscript_versions (id,manuscript_id,version_number,file_name,file_url,uploaded_by,status) VALUES (2061,206,1,'review.pdf','https://storage.invalid/review.pdf',4,'submitted')");
  dashboard = (await request('/api/adviser/dashboard', {}, token(9,'adviser'))).body.data;
  assert.equal(dashboard.summary.pendingReviews, 1);
  assert.equal(dashboard.manuscripts[0].review_date_kind, 'submitted');
  assert.equal(dashboard.manuscripts[0].review_date, dashboard.manuscripts[0].submitted_at);
  const revision = await request('/api/adviser/manuscripts/206/request-revision', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ remarks: 'Clarify the methodology.', dueDate: '2026-12-01' }) }, token(9,'adviser'));
  assert.equal(revision.response.status, 200);
  dashboard = (await request('/api/adviser/dashboard', {}, token(9,'adviser'))).body.data;
  assert.equal(dashboard.summary.pendingReviews, 0);
  assert.equal(dashboard.summary.revisionRequests, 3);
  assert.deepEqual(dashboard.manuscripts, []);
});

test('actual adviser frontend dashboard service reads authenticated database results end to end', async () => {
  const fs = require('node:fs');
  const ts = require('../../client/node_modules/typescript');
  const oldExtension = require.extensions['.ts'];
  const originalFetch = global.fetch;
  require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  global.fetch = (url, options) => originalFetch(String(url).replace('http://localhost:5000', base), options);
  try {
    const api = require('../../client/src/services/adviserReviewService.ts');
    const result = await api.getAdviserDashboard(token(9,'adviser'));
    assert.deepEqual(result.summary, { pendingReviews: 0, revisionRequests: 3, revisionManuscripts: 2, approvedManuscripts: 2, assignedStudents: 3 });
    assert.deepEqual(result.manuscripts, []);
  } finally {
    global.fetch = originalFetch;
    if (oldExtension) require.extensions['.ts'] = oldExtension;
    else delete require.extensions['.ts'];
  }
});


test('advisees include only active assigned lead and group authors, with all scoped manuscripts', async () => {
  const result = await request('/api/adviser/advisees?adviserId=5', {}, token(9,'adviser'));
  assert.equal(result.response.status, 200);
  assert.equal(result.response.headers.get('cache-control'), 'private, no-store');
  const { total, students } = result.body.data;
  assert.equal(total, 3);
  assert.deepEqual(students.map(student => student.id).sort(), [2,3,4]);
  const lead = students.find(student => student.id === 4);
  assert.equal(lead.manuscripts.filter(manuscript => manuscript.id === 201).length, 1);
  assert(lead.manuscripts.length > 1);
  assert(lead.manuscripts.every(manuscript => manuscript.author_role === 'lead'));
  assert(!lead.manuscripts.some(manuscript => manuscript.id === 205));
  const member = students.find(student => student.id === 2);
  assert.deepEqual(member.manuscripts.map(manuscript => manuscript.id).sort(), [201,202]);
  assert(member.manuscripts.every(manuscript => manuscript.author_role === 'member'));
  assert.equal(member.manuscripts.find(manuscript => manuscript.id === 201).latest_version, 2);
  assert.equal(students.find(student => student.id === 3).manuscripts[0].status, 'under_department_head_review');
  assert.equal(total, (await request('/api/adviser/dashboard', {}, token(9,'adviser'))).body.data.summary.assignedStudents);
  assert(!JSON.stringify(students).includes('file_url'));
  assert.deepEqual((await request('/api/adviser/advisees', {}, token(10,'adviser'))).body.data, { total: 0, students: [] });
});

test('advisee endpoint rejects unauthorized identities and sanitizes database failures', async () => {
  assert.equal((await request('/api/adviser/advisees', {}, null)).response.status, 401);
  assert.equal((await request('/api/adviser/advisees', {}, 'invalid')).response.status, 401);
  for (const role of ['student','department_head','admin']) assert.equal((await request('/api/adviser/advisees', {}, token(9,role))).response.status, 403);
  assert.equal((await request('/api/adviser/advisees', {}, token(11,'adviser'))).response.status, 403);
  const service = require('../src/services/adviserAdviseeService');
  const original = service.list;
  service.list = async () => { throw new Error('private query details'); };
  try {
    const result = await request('/api/adviser/advisees', {}, token(9,'adviser'));
    assert.equal(result.response.status, 500);
    assert(!JSON.stringify(result.body).includes('private query'));
  } finally { service.list = original; }
});


test('review history preserves separate version decisions, filters and real pagination', async () => {
  const result = await request('/api/adviser/reviews', {}, token(9,'adviser'));
  assert.equal(result.response.status, 200);
  assert.equal(result.body.data.pagination.total, 4);
  assert.equal(result.response.headers.get('cache-control'), 'private, no-store');
  const versionEvents = result.body.data.items.filter(item => item.manuscript_id === 203);
  assert.equal(versionEvents.length, 2);
  assert.deepEqual(versionEvents.map(item => item.version_number).sort(), [1,2]);
  assert.equal(new Set(versionEvents.map(item => item.id)).size, 2);
  assert(versionEvents.every(item => item.decision === 'approved'));
  const revision = await request('/api/adviser/reviews?decision=revision_required', {}, token(9,'adviser'));
  assert.equal(revision.body.data.pagination.total, 1);
  assert.equal((await request('/api/adviser/reviews?search=Test%20User%203', {}, token(9,'adviser'))).body.data.pagination.total, 2);
  assert.equal((await request('/api/adviser/reviews?search=Dashboard%20manuscript%20203', {}, token(9,'adviser'))).body.data.pagination.total, 2);
  assert.equal((await request('/api/adviser/reviews?search=%25', {}, token(9,'adviser'))).body.data.pagination.total, 0);
  const first = (await request('/api/adviser/reviews?pageSize=1', {}, token(9,'adviser'))).body.data;
  const second = (await request('/api/adviser/reviews?pageSize=1&page=2', {}, token(9,'adviser'))).body.data;
  assert.notEqual(first.items[0].id, second.items[0].id);
  assert.equal(first.pagination.totalPages, 4);
  const oldest = (await request('/api/adviser/reviews?sort=oldest', {}, token(9,'adviser'))).body.data.items;
  assert.deepEqual(oldest.map(item => item.id), [...result.body.data.items].reverse().map(item => item.id));
  const detail = (await request('/api/adviser/reviews/' + revision.body.data.items[0].id, {}, token(9,'adviser'))).body.data;
  assert.equal(detail.remarks, 'Clarify the methodology.');
  assert.equal(detail.version_number, 1);
  assert.equal(detail.revisions.length, 1);
  assert.equal(detail.revisions[0].due_date, '2026-12-01');
  assert.equal(detail.can_access_pdf, 0);
  assert(!JSON.stringify(detail).includes('file_url'));
  assert.equal((await request('/api/adviser/reviews', {}, token(10,'adviser'))).body.data.pagination.total, 0);
});

test('historical PDF reads preserve exact-version access and reviews are immutable', async () => {
  await connection.query("INSERT INTO manuscripts (id,student_id,adviser_id,title,status,current_version,submitted_at) VALUES (207,4,9,'Returned manuscript','under_adviser_review',1,NOW())");
  await connection.query("INSERT INTO manuscript_versions (id,manuscript_id,version_number,file_name,file_url,uploaded_by,status) VALUES (2071,207,1,'reviewed.pdf','https://storage.invalid/reviewed.pdf',4,'submitted')");
  const [insert] = await connection.query("INSERT INTO reviews (manuscript_version_id,reviewer_id,reviewer_role,decision,remarks,reviewed_at) VALUES (2071,9,'adviser','revision_required','Original feedback',NOW())");
  const id = insert.insertId;
  const detail = (await request('/api/adviser/reviews/' + id, {}, token(9,'adviser'))).body.data;
  assert.equal(detail.can_access_pdf, 1);
  const pdf = await fetch(base + '/api/adviser/reviews/' + id + '/file', { headers: { Authorization: 'Bearer ' + token(9,'adviser') } });
  assert.equal(pdf.status, 200);
  assert.equal(await pdf.text(), '%PDF-test');
  const beforeReads = reads;
  assert.equal((await request('/api/adviser/reviews/' + id + '/file', {}, token(10,'adviser'))).response.status, 404);
  await connection.query('UPDATE manuscripts SET current_version=2 WHERE id=207');
  assert.equal((await request('/api/adviser/reviews/' + id + '/file', {}, token(9,'adviser'))).response.status, 404);
  assert.equal(reads, beforeReads, 'storage is not accessed for forbidden or mismatched versions');
  assert.equal((await request('/api/adviser/reviews/' + id, {}, token(10,'adviser'))).response.status, 404);
  assert.equal((await request('/api/adviser/reviews', {}, null)).response.status, 401);
  assert.equal((await request('/api/adviser/reviews', {}, token(4,'student'))).response.status, 403);
  assert.equal((await request('/api/adviser/reviews', {}, token(11,'adviser'))).response.status, 403);
  for (const query of ['decision=unknown','sort=constructor','page=0','pageSize=51']) assert.equal((await request('/api/adviser/reviews?' + query, {}, token(9,'adviser'))).response.status, 400);
  assert.equal((await request('/api/adviser/reviews/bad-id', {}, token(9,'adviser'))).response.status, 400);
  const mutation = await fetch(base + '/api/adviser/reviews/' + id, { method: 'POST', headers: { Authorization: 'Bearer ' + token(9,'adviser') } });
  assert.equal(mutation.status, 404);
  const [rows] = await connection.execute('SELECT decision,remarks FROM reviews WHERE id=?', [id]);
  assert.equal(rows[0].decision, 'revision_required');
  assert.equal(rows[0].remarks, 'Original feedback');
});


test('history retains orphaned review events without granting PDF access', async () => {
  // Deliberately simulate existing-data corruption only in the isolated test database.
  await connection.query('SET FOREIGN_KEY_CHECKS=0');
  try {
    await connection.query("INSERT INTO manuscript_versions (id,manuscript_id,version_number,file_name,file_url,uploaded_by,status) VALUES (9991,999,7,'orphan.pdf','https://storage.invalid/orphan.pdf',4,'approved')");
  } finally { await connection.query('SET FOREIGN_KEY_CHECKS=1'); }
  const [insert] = await connection.query("INSERT INTO reviews (manuscript_version_id,reviewer_id,reviewer_role,decision,remarks,reviewed_at) VALUES (9991,9,'adviser','approved','Preserved decision',NOW())");
  const id = insert.insertId;
  const history = (await request('/api/adviser/reviews', {}, token(9,'adviser'))).body.data;
  const event = history.items.find(item => item.id === id);
  assert(event);
  assert.equal(event.title, null);
  assert.equal(event.version_number, 7);
  assert.equal(event.decision, 'approved');
  assert.equal(event.can_access_pdf, 0);
  const detail = (await request('/api/adviser/reviews/' + id, {}, token(9,'adviser'))).body.data;
  assert.equal(detail.remarks, 'Preserved decision');
  const beforeReads = reads;
  assert.equal((await request('/api/adviser/reviews/' + id + '/file', {}, token(9,'adviser'))).response.status, 404);
  assert.equal(reads, beforeReads);
});

function revisionForm(revisionId, currentVersion = 1, content = '%PDF-1.7\nrevision content', response = '') {
  const form = new FormData();
  form.append('revisionId', String(revisionId));
  form.append('currentVersion', String(currentVersion));
  form.append('response', response);
  if (content !== null) form.append('pdf', new Blob([content], { type: 'application/pdf' }), 'revision.pdf');
  return form;
}
async function revisionFixture(id, role = 'adviser', state = 'pending') {
  const status = role === 'adviser' ? 'revision_required' : 'department_head_revision_required';
  await connection.execute("INSERT INTO manuscripts (id,student_id,adviser_id,department_head_id,title,status,current_version,submitted_at) VALUES (?,1,5,6,'Revision integration',?,1,'2026-10-01 10:00:00')", [id,status]);
  await connection.execute("INSERT INTO manuscript_versions (id,manuscript_id,version_number,file_name,file_url,uploaded_by,status) VALUES (?,?,1,'original.pdf','https://storage.invalid/original.pdf',1,'revision_required')", [id * 10,id]);
  await connection.execute('INSERT INTO manuscript_members (manuscript_id,student_id,is_lead) VALUES (?,2,0)', [id]);
  if (role === 'department_head') await connection.execute("INSERT INTO reviews (manuscript_version_id,reviewer_id,reviewer_role,decision,remarks,reviewed_at) VALUES (?,5,'adviser','approved','Original approval',NOW())", [id*10]);
  const [review] = await connection.execute("INSERT INTO reviews (manuscript_version_id,reviewer_id,reviewer_role,decision,remarks,reviewed_at) VALUES (?,?,?,'revision_required','Specific requested changes',NOW())", [id*10,role==='adviser'?5:6,role]);
  const [revision] = await connection.execute("INSERT INTO revision_requests (manuscript_id,manuscript_version_id,requested_by,reviewer_role,remarks,due_date,status) VALUES (?,?,?,?,'Specific requested changes',?,?)", [id,id*10,role==='adviser'?5:6,role,require('../src/utils/revisionDeadline').todayInManila(new Date(Date.now()+7*86400000)),state]);
  return { revisionId: revision.insertId, reviewId: review.insertId };
}

test('adviser revision creates a new version, retains original data, resolves request and refreshes dashboard', async () => {
  const { revisionId, reviewId } = await revisionFixture(301, 'adviser', 'overdue');
  const before = (await request('/api/manuscripts/dashboard')).body.data.summary;
  assert.equal((await request('/api/manuscripts/301')).body.data.permissions.canResubmit, true);
  assert.equal((await request('/api/manuscripts/301', {}, token(2))).body.data.permissions.canResubmit, true);
  const result = await request('/api/manuscripts/301/revisions', { method: 'POST', body: revisionForm(revisionId,1,undefined,'  Addressed the requested changes.  ') });
  assert.equal(result.response.status, 201);
  assert.deepEqual(result.body.data, { manuscriptId:301,current_version:2,status:'under_adviser_review' });
  const detail = (await request('/api/manuscripts/301')).body.data;
  assert.equal(detail.permissions.canResubmit, false);
  assert.equal(detail.versions.length, 2);
  assert.equal(detail.versions[1].file_name, 'original.pdf');
  assert.equal(detail.versions[0].change_summary, 'Addressed the requested changes.');
  assert.equal(detail.reviews.find(item=>item.id===reviewId).remarks, 'Specific requested changes');
  assert.equal(detail.revisions[0].status,'resolved');
  assert.equal(detail.revisions[0].reviewer_name,'Test User 5');
  assert.equal(detail.revisions[0].manuscript_version_id,3010);
  const [rows] = await connection.execute('SELECT submitted_at FROM manuscripts WHERE id=301');
  assert.equal(rows[0].submitted_at.toISOString().slice(0,10),'2026-10-01');
  const dashboard = (await request('/api/manuscripts/dashboard')).body.data;
  assert.equal(dashboard.summary.requiringRevision, before.requiringRevision-1);
  assert.equal(dashboard.summary.pendingReviews,before.pendingReviews+1);
  assert(!dashboard.requiredActions.some(item=>item.id===301));
  assert(dashboard.updates.some(item=>item.description?.includes('Submitted version 2')));
  assert((await request('/api/adviser/manuscripts',{},token(5,'adviser'))).body.data.some(item=>item.id===301));
  assert.equal((await request('/api/manuscripts/301/revisions',{method:'POST',body:revisionForm(revisionId)})).response.status,409);
  assert.equal((await request('/api/manuscripts/301')).body.data.versions.length,2);
});

test('department head revision returns directly to the head without inventing a new adviser decision', async () => {
  const { revisionId }=await revisionFixture(302,'department_head');
  const result=await request('/api/manuscripts/302/revisions',{method:'POST',body:revisionForm(revisionId)});
  assert.equal(result.response.status,201);
  assert.equal(result.body.data.status,'under_department_head_review');
  const detail=(await request('/api/manuscripts/302')).body.data;
  assert.equal(detail.current_version,2);
  assert.equal(detail.reviews.length,2);
  assert(detail.reviews.every(review=>review.version_number===1));
  assert.equal(detail.revisions[0].status,'resolved');
  assert(!(await request('/api/adviser/manuscripts',{},token(5,'adviser'))).body.data.some(item=>item.id===302));
  const [notifications]=await connection.execute("SELECT user_id FROM notifications WHERE manuscript_id=302 AND title='Manuscript revision submitted'");
  assert.deepEqual(notifications.map(item=>item.user_id),[6]);
});

test('revision authorization and validation reject unrelated users, stale member requests and invalid PDFs before storage', async () => {
  const { revisionId }=await revisionFixture(303);
  const storage=require('../src/services/r2Service');
  const original=storage.uploadPdf;
  let uploads=0;
  storage.uploadPdf=async(...args)=>{uploads++;return original(...args);};
  try {
    const post=(body,identity=token())=>request('/api/manuscripts/303/revisions',{method:'POST',body},identity);
    assert.equal((await post(revisionForm(revisionId),null)).response.status,401);
    assert.equal((await post(revisionForm(revisionId),token(5,'adviser'))).response.status,403);
    assert.equal((await post(revisionForm(revisionId),token(3))).response.status,404);
    assert.equal((await post(revisionForm(revisionId,2),token(2))).response.status,409);
    assert.equal((await post(revisionForm(revisionId),token(7))).response.status,403);
    for(const [rid,version,content] of [[revisionId,1,null],[revisionId,1,'not a PDF'],['bad',1,undefined]]) {
      assert.equal((await post(revisionForm(rid,version,content))).response.status,400);
    }
    assert.equal((await post(revisionForm(revisionId+1))).response.status,409);
    assert.equal((await post(revisionForm(revisionId,2))).response.status,409);
    assert.equal((await post(revisionForm(revisionId,1,undefined,'x'.repeat(10001)))).response.status,400);
    await connection.query("UPDATE revision_requests SET status='resolved' WHERE manuscript_id=303");
    assert.equal((await post(revisionForm(revisionId))).response.status,409);
    assert.equal(uploads,0);
    assert.equal((await request('/api/manuscripts/303')).body.data.versions.length,1);
  } finally {storage.uploadPdf=original;}
});

test('head revisions require a matching assigned requester and recorded adviser approval', async()=>{
  const { revisionId }=await revisionFixture(304,'department_head');
  await connection.query("DELETE r FROM reviews r INNER JOIN manuscript_versions v ON v.id=r.manuscript_version_id WHERE v.manuscript_id=304 AND r.reviewer_role='adviser'");
  assert.equal((await request('/api/manuscripts/304')).body.data.permissions.canResubmit,false);
  assert.equal((await request('/api/manuscripts/304/revisions',{method:'POST',body:revisionForm(revisionId)})).response.status,409);
  const fixture=await revisionFixture(305);
  await connection.query('UPDATE revision_requests SET requested_by=9 WHERE manuscript_id=305');
  assert.equal((await request('/api/manuscripts/305/revisions',{method:'POST',body:revisionForm(fixture.revisionId)})).response.status,409);
});

test('upload and database failures roll back resubmission and clean up newly uploaded objects', async()=>{
  const {revisionId}=await revisionFixture(306);
  const storage=require('../src/services/r2Service');
  const model=require('../src/models/manuscriptRevisionModel');
  const originalUpload=storage.uploadPdf,originalDelete=storage.deletePdf,originalCreate=model.createVersion;
  let removed=0;
  try {
    storage.uploadPdf=async()=>{throw new Error('private storage failure');};
    let result=await request('/api/manuscripts/306/revisions',{method:'POST',body:revisionForm(revisionId)});
    assert.equal(result.response.status,500);
    assert(!JSON.stringify(result.body).includes('private storage'));
    assert.equal((await request('/api/manuscripts/306')).body.data.current_version,1);
    storage.uploadPdf=originalUpload;
    storage.deletePdf=async()=>{removed++;};
    model.createVersion=async(...args)=>{await originalCreate(...args);throw new Error('private SQL failure');};
    result=await request('/api/manuscripts/306/revisions',{method:'POST',body:revisionForm(revisionId)});
    assert.equal(result.response.status,500);
    assert.equal(removed,1);
    const detail=(await request('/api/manuscripts/306')).body.data;
    assert.equal(detail.current_version,1);
    assert.equal(detail.versions.length,1);
    assert.equal(detail.revisions[0].status,'pending');
  } finally {storage.uploadPdf=originalUpload;storage.deletePdf=originalDelete;model.createVersion=originalCreate;}
});

test('simultaneous revision requests serialize to exactly one new version and one upload', async()=>{
  const {revisionId}=await revisionFixture(307);
  const database=require('../src/db/database');
  const originalGet=database.getConnection;
  const storage=require('../src/services/r2Service'),originalUpload=storage.uploadPdf;
  const leases=[];
  let uploads=0;
  database.getConnection=async()=>{
    const lease=await pool.getConnection();
    await lease.query('USE '+testDatabase);
    leases.push(lease);
    return {execute:(...args)=>lease.execute(...args),beginTransaction:()=>lease.beginTransaction(),commit:()=>lease.commit(),rollback:()=>lease.rollback(),release(){}};
  };
  storage.uploadPdf=async(...args)=>{uploads++;await new Promise(resolve=>setTimeout(resolve,40));return originalUpload(...args);};
  try {
    const results=await Promise.all([1,2].map(()=>request('/api/manuscripts/307/revisions',{method:'POST',body:revisionForm(revisionId)})));
    assert.deepEqual(results.map(item=>item.response.status).sort(),[201,409]);
    assert.equal(uploads,1);
    const [versions]=await connection.execute('SELECT version_number FROM manuscript_versions WHERE manuscript_id=307 ORDER BY version_number');
    assert.deepEqual(versions.map(item=>item.version_number),[1,2]);
  } finally {
    database.getConnection=originalGet;
    storage.uploadPdf=originalUpload;
    for(const lease of leases) {await lease.query('USE '+connection.config.database);lease.release();}
  }
});

test('actual client revision service creates and reads the new database version and emits one refresh event',async()=>{
  const {revisionId}=await revisionFixture(308);
  const oldFetch=global.fetch,oldWindow=global.window;
  global.window=new EventTarget();
  let changes=0;
  window.addEventListener('manuscripts-changed',()=>changes++);
  global.fetch=(url,options)=>oldFetch(String(url).replace('http://localhost:5000',base),options);
  try {
    const api=require('../../client/src/services/manuscriptService.ts');
    const input={pdf:new File(['%PDF-1.7\nclient integration'],'updated.pdf',{type:'application/pdf'}),response:'Methods clarified',revisionId,currentVersion:1};
    const result=await api.submitManuscriptRevision(token(),308,input);
    assert.equal(result.current_version,2);
    const detail=await api.getStudentManuscript(token(),'308');
    assert.equal(detail.versions[0].file_name,'updated.pdf');
    assert.equal(detail.versions[0].change_summary,'Methods clarified');
    assert.equal(changes,1);
    await assert.rejects(()=>api.submitManuscriptRevision(token(),308,input),/no active revision/);
    assert.equal(changes,1);
    const decision=await request('/api/adviser/manuscripts/308/request-revision',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({remarks:'Second cycle',dueDate:'2099-12-01'})},token(5,'adviser'));
    assert.equal(decision.response.status,200);
    const next=await api.getStudentManuscript(token(),'308');
    assert.equal(next.permissions.canResubmit,true);
    assert(next.permissions.revisionRequestId!==revisionId);
    const second=await api.submitManuscriptRevision(token(),308,{...input,revisionId:next.permissions.revisionRequestId,currentVersion:2});
    assert.equal(second.current_version,3);
    const history=await api.getStudentManuscript(token(),'308');
    assert.equal(history.versions.length,3);
    assert.deepEqual(history.reviews.map(item=>item.version_number).sort(),[1,2]);
    assert(history.revisions.every(item=>item.status==='resolved'));
    assert.equal(changes,2);
  } finally {global.fetch=oldFetch;global.window=oldWindow;}
});


test('submission advisers are department-scoped and author identity/order is enforced end to end', async () => {
  await connection.query("INSERT INTO departments(id,name) VALUES (801,'Other test department')");
  await connection.query("INSERT INTO programs(id,department_id,name,code) VALUES (801,1,'Other program in same department','SAME'),(802,801,'Other department program','OTHER')");
  for (const [id, role, active, program, department] of [[801,'adviser',1,801,1],[802,'adviser',1,802,801],[803,'student',1,1,1],[804,'adviser',0,1,1],[805,'adviser',1,null,1]]) {
    await connection.execute('INSERT INTO users(id,first_name,last_name,email,password_hash,role,is_active,program_id,department_id) VALUES (?,?,?,?,?,?,?,?,?)',
      [id,'Selection','Test '+id,'selection'+id+'@example.invalid','unused',role,active,program,department]);
  }
  const options = (await request('/api/manuscripts/options')).body.data;
  assert(options.advisers.some(adviser => adviser.id === 801));
  assert(options.advisers.some(adviser => adviser.id === 805));
  assert(options.advisers.every(adviser => adviser.department_id === 1));
  assert(!options.advisers.some(adviser => [802,803,804].includes(adviser.id)));
  const input = { title: 'Department-scoped author selection', authorIds: [1,3,2], programId: 1, departmentId: 1, adviserId: 801 };
  const save = body => request('/api/manuscripts/drafts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const missingAuthors = await save({ ...input, authorIds: [] });
  assert.equal(missingAuthors.response.status, 400);
  assert.equal(missingAuthors.body.message, 'Select at least one student author.');
  for (const invalid of [{ ...input, authorIds: [2,1] }, { ...input, authorIds: [1,2,2] }, { ...input, authorIds: [1,801] },
    { ...input, programId: 801 },
    { ...input, departmentId: 801, programId: 802, adviserId: 802 }]) {
    assert.equal((await save(invalid)).response.status, 400);
  }
  const saved = await save(input);
  assert.equal(saved.response.status, 201);
  const id = saved.body.data.manuscriptId;
  const detail = (await request('/api/manuscripts/'+id)).body.data;
  assert.equal(detail.student_id, 1);
  assert.equal(detail.adviser_id, 5); // Supplied adviser IDs cannot override the approved assignment.
  assert.deepEqual(detail.members.map(member => member.id), [1,3,2]);
  const form = new FormData();
  for (const [key,value] of Object.entries({ ...input, manuscriptId: id })) form.append(key, Array.isArray(value) ? JSON.stringify(value) : String(value));
  form.append('pdf', new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), 'authors.pdf');
  assert.equal((await request('/api/manuscripts', { method: 'POST', body: form })).response.status, 200);
  assert.equal((await request('/api/manuscripts/'+id)).body.data.status, 'under_adviser_review');
  await connection.execute('UPDATE users SET department_id=NULL WHERE id=1');
  try {
    assert.deepEqual((await request('/api/manuscripts/options')).body.data.advisers, []);
    const invalid = await save(input);
    assert.equal(invalid.response.status, 400);
    assert.match(invalid.body.message, /Contact the administrator/);
  } finally { await connection.execute('UPDATE users SET department_id=1 WHERE id=1'); }
});

 test('submission derives academic IDs and rejects missing or inconsistent profile assignments', async () => {
  const save = () => request('/api/manuscripts/drafts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Profile-derived draft', authorIds: [1], adviserId: 801 }) });
  assert.equal((await save()).response.status, 201);
  for (const [program, department] of [[null,1],[1,null],[802,1]]) {
    await connection.execute('UPDATE users SET program_id=?, department_id=? WHERE id=1', [program,department]);
    try {
      const result = await save();
      assert.equal(result.response.status,400);
      assert.match(result.body.message,/Contact the administrator/);
    } finally { await connection.execute('UPDATE users SET program_id=1, department_id=1 WHERE id=1'); }
  }
  const [rows] = await connection.execute('SELECT program_id, department_id FROM users WHERE id=1');
  assert.deepEqual([rows[0].program_id,rows[0].department_id],[1,1]);
 });


test('expired revision resubmissions are blocked and only the responsible reviewer can extend each role deadline', async () => {
  const dates = require('../src/utils/revisionDeadline');
  const future = days => dates.todayInManila(new Date(Date.now() + days * 86400000));
  for (const [index, role] of ['adviser', 'department_head'].entries()) {
    const id = 801 + index;
    const {revisionId, reviewId} = await revisionFixture(id, role);
    const previous = '2020-01-01';
    await connection.execute("UPDATE revision_requests SET due_date=?,status='overdue' WHERE id=?", [previous, revisionId]);
    const detail = (await request('/api/manuscripts/' + id)).body.data;
    assert.equal(detail.permissions.canResubmit, false);
    assert.equal(detail.permissions.revisionRequestId, revisionId);
    const beforeVersions = detail.versions.length;
    const late = await request('/api/manuscripts/' + id + '/revisions', {method:'POST', body:revisionForm(revisionId)});
    assert.equal(late.response.status, 409);
    assert.equal(late.body.message, dates.DEADLINE_PASSED);
    assert.equal((await request('/api/manuscripts/' + id)).body.data.versions.length, beforeVersions);
    const root = '/api/' + (role === 'adviser' ? 'adviser' : 'head') + '/manuscripts/' + id;
    const reviewer = token(role === 'adviser' ? 5 : 6, role);
    const body = {revisionId, currentVersion:1, dueDate:future(9)};
    const options = value => ({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
    assert.equal((await request(root + '/extend-deadline',options(body),null)).response.status,401);
    assert.equal((await request(root + '/extend-deadline',options(body))).response.status,403);
    const wrong = token(role === 'adviser' ? 9 : 7, role);
    assert.equal((await request(root + '/extend-deadline',options(body),wrong)).response.status,403);
    for(const dueDate of ['2026-02-30','2020-01-01',dates.todayInManila()]) {
      assert.equal((await request(root+'/extend-deadline',options({...body,dueDate}),reviewer)).response.status,400);
    }
    assert.equal((await request(root+'/extend-deadline',options({...body,currentVersion:2}),reviewer)).response.status,409);
    const updated = await request(root + '/extend-deadline', options(body), reviewer);
    assert.equal(updated.response.status,200);
    assert.equal(updated.body.data.due_date,body.dueDate);
    const restored = (await request('/api/manuscripts/' + id)).body.data;
    assert.equal(restored.permissions.canResubmit,true);
    assert.equal(restored.status, detail.status);
    assert.equal(restored.current_version,1);
    assert.equal(restored.reviews.find(review=>review.id===reviewId).remarks,'Specific requested changes');
    assert.equal((await request(root+'/extend-deadline',options(body),reviewer)).response.status,400);
    const [logs] = await connection.execute("SELECT description FROM activity_logs WHERE manuscript_id=? AND action='revision_deadline_extended'",[id]);
    assert.equal(logs.length,1);assert(logs[0].description.includes(previous));assert(logs[0].description.includes(body.dueDate));
    const [notices] = await connection.execute("SELECT user_id FROM notifications WHERE manuscript_id=? AND title='Revision deadline extended'",[id]);
    assert.deepEqual(notices.map(row=>row.user_id),[1]);
    const read = await request(root,{},reviewer);
    assert.equal(read.response.status,200);assert.equal(read.body.data.activeRevision.id,revisionId);
    const resubmitted = await request('/api/manuscripts/'+id+'/revisions',{method:'POST',body:revisionForm(revisionId)});
    assert.equal(resubmitted.response.status,201);
    assert.equal(resubmitted.body.data.status,role==='adviser'?'under_adviser_review':'under_department_head_review');
    assert.equal((await request(root+'/extend-deadline',options({...body,dueDate:future(10)}),reviewer)).response.status,403);
  }
});


test('deadline extensions roll back notifications and deadline changes together and serialize parallel extensions', async () => {
  const deadline = require('../src/utils/revisionDeadline');
  const future = days => deadline.todayInManila(new Date(Date.now() + days * 86400000));
  const { revisionId } = await revisionFixture(803);
  const url = '/api/adviser/manuscripts/803/extend-deadline';
  const options = dueDate => ({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revisionId,currentVersion:1,dueDate})});
  const originalExecute = connection.execute;
  connection.execute = function(sql,...args) {
    if (sql.startsWith('INSERT INTO notifications')) throw new Error('Simulated extension notification failure');
    return originalExecute.call(this,sql,...args);
  };
  try { assert.equal((await request(url,options(future(10)),token(5,'adviser'))).response.status,500); }
  finally { connection.execute = originalExecute; }
  const [requests] = await connection.execute("SELECT DATE_FORMAT(due_date,'%Y-%m-%d') AS due_date FROM revision_requests WHERE id=?",[revisionId]);
  assert.equal(requests[0].due_date,future(7));
  const [logs] = await connection.execute("SELECT id FROM activity_logs WHERE manuscript_id=803 AND action='revision_deadline_extended'");
  assert.equal(logs.length,0);
  const database = require('../src/db/database');
  const originalGetConnection = database.getConnection;
  database.getConnection = async () => {
    const independent = await pool.getConnection();
    await independent.query('USE '+testDatabase);
    return independent;
  };
  try {
    const parallel = await Promise.all([1,2].map(()=>request(url,options(future(10)),token(5,'adviser'))));
    assert.deepEqual(parallel.map(result=>result.response.status).sort(),[200,400]);
  } finally { database.getConnection = originalGetConnection; }
  await connection.execute("UPDATE users SET is_active=0 WHERE id=5");
  try { assert.equal((await request(url,options(future(11)),token(5,'adviser'))).response.status,403); }
  finally { await connection.execute("UPDATE users SET is_active=1 WHERE id=5"); }
  await connection.execute("UPDATE manuscripts SET status='approved' WHERE id=803");
  assert.equal((await request(url,options(future(11)),token(5,'adviser'))).response.status,403);
});


test('every research member can resubmit to the correct reviewer while deadlines and unrelated-user restrictions remain enforced',async()=>{
  for(const [index,role] of ['adviser','department_head'].entries()){
    const id=810+index;const {revisionId}=await revisionFixture(id,role);
    const detail=(await request('/api/manuscripts/'+id,{},token(2))).body.data;
    assert.equal(detail.permissions.canResubmit,true);
    const result=await request('/api/manuscripts/'+id+'/revisions',{method:'POST',body:revisionForm(revisionId)},token(2));
    assert.equal(result.response.status,201);
    assert.equal(result.body.data.status,role==='adviser'?'under_adviser_review':'under_department_head_review');
    const [versions]=await connection.execute('SELECT uploaded_by FROM manuscript_versions WHERE manuscript_id=? AND version_number=2',[id]);
    assert.equal(versions[0].uploaded_by,2);
    const [manuscripts]=await connection.execute('SELECT student_id FROM manuscripts WHERE id=?',[id]);
    assert.equal(manuscripts[0].student_id,1);
    assert.equal((await request('/api/manuscripts/'+id+'/revisions',{method:'POST',body:revisionForm(revisionId)},token(1))).response.status,409);
  }
  const {revisionId}=await revisionFixture(812);
  await connection.execute("UPDATE revision_requests SET due_date='2020-01-01' WHERE id=?",[revisionId]);
  assert.equal((await request('/api/manuscripts/812',{},token(2))).body.data.permissions.canResubmit,false);
  assert.equal((await request('/api/manuscripts/812/revisions',{method:'POST',body:revisionForm(revisionId)},token(2))).response.status,409);
});
