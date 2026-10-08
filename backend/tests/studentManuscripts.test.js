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
  await connection.query("INSERT INTO departments (id,name) VALUES (1,'Test Department')");
  await connection.query("INSERT INTO programs (id,department_id,name,code) VALUES (1,1,'Test Program','TEST')");
  for (const [id, role, active] of [[1,'student',1],[2,'student',1],[3,'student',1],[4,'student',1],[5,'adviser',1],[6,'department_head',1],[7,'student',0],[8,'admin',1]]) {
    await connection.execute('INSERT INTO users (id,first_name,last_name,email,password_hash,role,is_active,program_id,department_id) VALUES (?,?,?,?,?,?,?,?,?)',
      [id,'Test','User ' + id,'user' + id + '@example.invalid','unused',role,active,1,1]);
  }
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
  assert.equal((await request('/api/manuscripts/drafts', options, token(2))).response.status, 404);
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
