const { test, after } = require('node:test');
require('./helpers/approvedAdviserSession')(test);
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('../src/db/database');
const model = require('../src/models/adminDashboardModel');
after(() => db.end());

test('dashboard rejects inactive or missing administrators before reading records', async () => {
  await assert.rejects(model.dashboard(9, run => run({ execute: async (sql, values) => {
    assert.match(sql, /is_active=1/);
    assert.deepEqual(values, [9]);
    return [[]];
  } })), { statusCode: 403 });
});

test('dashboard returns aggregate counts, empty lists and current-version QR issues', async () => {
  const queries = [];
  const results = [[{ id: 9 }], [{ totalUsers: 3, activeUsers: 2 }],
    [{ totalManuscripts: 4, approved: 1, inWorkflow: 2 }], [], [], [], [{ pendingIssues: 1 }]];
  const data = await model.dashboard(9, run => run({ execute: async sql => {
    queries.push(sql);
    return [results.shift()];
  } }));
  assert.equal(data.stats.totalManuscripts, 4);
  assert.equal(data.stats.pendingIssues, 1);
  assert.deepEqual(data.logs, []);
  assert.match(queries[3], /COALESCE\(h.department_id,s.department_id\)/);
  assert.match(queries[4], /status<>'draft'/);
  assert.match(queries[6], /v.version_number=m.current_version/);
  assert.match(queries[6], /source_type='student_submission'/);
});

test('dashboard propagates database failures', async () => {
  await assert.rejects(model.dashboard(9, run => run({ execute: async () => { throw new Error('database unavailable'); } })), /database unavailable/);
});

test('HTTP dashboard enforces authentication and administrator role and forwards errors', async () => {
  const original = model.dashboard;
  const secret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'admin-dashboard-test-secret';
  const app = express();
  app.use('/api/admin', require('../src/routes/adminDashboardRoutes'));
  app.use((error, req, res, next) => res.status(500).json({ success: false, message: 'Database unavailable' }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/admin/dashboard`;
  const headers = role => ({ Authorization: 'Bearer ' + jwt.sign({ id: 9, email: 'test@example.com', role }, process.env.JWT_SECRET) });
  try {
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await fetch(url, { headers: { Authorization: 'Bearer invalid' } })).status, 401);
    for (const role of ['student', 'adviser', 'department_head']) assert.equal((await fetch(url, { headers: headers(role) })).status, 403);
    model.dashboard = async id => { assert.equal(id, 9); return { stats: { totalUsers: 3 } }; };
    const response = await fetch(url, { headers: headers('administrator') });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data.stats.totalUsers, 3);
    assert.equal((await fetch(url, { headers: headers('admin') })).status, 200);
    model.dashboard = async () => { throw new Error('database unavailable'); };
    assert.equal((await fetch(url, { headers: headers('administrator') })).status, 500);
  } finally {
    model.dashboard = original;
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
    await new Promise(resolve => server.close(resolve));
  }
});
