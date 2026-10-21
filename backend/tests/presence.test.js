const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
require('dotenv').config({ quiet: true });
const source = require('../src/db/database');
const database = 'rrms_presence_test_' + crypto.randomBytes(8).toString('hex');
let admin, pool, server, base, created = false, presence, model;
const mails = [];
const hash = token => crypto.createHash('sha256').update(token).digest('hex');

async function request(path, token, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch(base + path, { method,
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}
async function login(id = 1) {
  const result = await request('/api/auth/login', null, { email: `presence${id}@evsu.edu.ph`, password: 'password123' });
  assert.equal(result.status, 200);
  return result.body.data.token;
}
const status = token => request('/api/presence/me', token);

before(async () => {
  admin = await source.getConnection();
  const definitions = [];
  for (const table of ['departments', 'programs', 'users']) {
    const [rows] = await admin.query('SHOW CREATE TABLE ' + table);
    definitions.push(rows[0]['Create Table']);
  }
  await admin.query('CREATE DATABASE ' + database); created = true;
  await admin.query('USE ' + database);
  for (const definition of definitions) await admin.query(definition);
  await require('../scripts/migrateAdviserAccounts')(admin);
  await require('../scripts/migrateEmailVerification')(admin);
  await require('../scripts/migrateLoginCodes')(admin);
  await require('../scripts/migratePresence')(admin);
  const password = await bcrypt.hash('password123', 4);
  for (const [id, role, active, state] of [[1, 'student', 1, 'approved'], [2, 'adviser', 1, 'approved'], [3, 'admin', 1, 'approved'], [4, 'student', 0, 'approved'], [5, 'adviser', 1, 'pending'], [6, 'adviser', 1, 'rejected']]) {
    await admin.execute("INSERT INTO users(id,first_name,last_name,email,password_hash,role,is_active,account_status,email_verified_at) VALUES(?,'Presence','Fixture',?,?,?,?,?,UTC_TIMESTAMP())",
      [id, `presence${id}@evsu.edu.ph`, password, role, active, state]);
  }
  pool = mysql.createPool({ host: process.env.DB_HOST, port: process.env.DB_PORT || 3306, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database, connectionLimit: 4 });
  require.cache[require.resolve('../src/db/database')].exports = pool;
  process.env.JWT_SECRET = 'presence-integration-test-secret';
  require('../src/services/emailService').sendOrLog = async mail => { mails.push(mail); };
  presence = require('../src/services/presenceService');
  model = require('../src/models/presenceModel');
  const app = express(); app.use(express.json());
  app.use('/api/auth', require('../src/routes/authRoutes'));
  app.use('/api/presence', require('../src/routes/presenceRoutes'));
  app.get('/protected', require('../src/middleware/authMiddleware'), (req, res) => res.json({ success: true, id: req.user.id }));
  app.use((error, req, res, next) => res.status(error.statusCode || 500).json({ success: false, message: error.statusCode ? error.message : 'Internal server error' }));
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});
beforeEach(async () => { await pool.execute('UPDATE user_presence_sessions SET revoked_at=UTC_TIMESTAMP() WHERE revoked_at IS NULL'); });
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (pool) await pool.end();
  if (created && /^rrms_presence_test_[a-f0-9]{16}$/.test(database)) await admin.query('DROP DATABASE ' + database);
  if (admin) admin.release();
  await source.end();
});

test('presence migration is repeatable and preserves account activation and session data', async () => {
  const token = await login();
  const [before] = await pool.execute('SELECT id,is_active,account_status FROM users ORDER BY id');
  await require('../scripts/migratePresence')(pool);
  await require('../scripts/migratePresence')(pool);
  assert.deepEqual((await pool.execute('SELECT id,is_active,account_status FROM users ORDER BY id'))[0], before);
  assert.equal((await status(token)).body.data.online, true);
});

test('password web login and emailed-code mobile login create independent online sessions', async () => {
  const web = await login();
  const challenge = await request('/api/auth/login/code', null, { email: 'presence1@evsu.edu.ph', password: 'password123' });
  assert.equal(challenge.status, 200);
  assert.equal((await status(web)).body.data.activeSessions, 1, 'requesting a code does not open a session');
  const code = mails.at(-1).text.match(/\n\n(\d{6})\n\n/)[1];
  const verified = await request('/api/auth/login/verify-code', null, { challenge_token: challenge.body.data.challenge_token, code });
  assert.equal(verified.status, 200);
  const mobile = verified.body.data.token;
  assert.notEqual(web, mobile);
  assert.notEqual(jwt.decode(web).jti, jwt.decode(mobile).jti);
  assert.deepEqual((await status(web)).body.data, { online: true, activeSessions: 2 });
  assert.deepEqual((await status(mobile)).body.data, { online: true, activeSessions: 2 });
  const [rows] = await pool.execute('SELECT token_hash FROM user_presence_sessions WHERE user_id=1 AND revoked_at IS NULL');
  assert.deepEqual(new Set(rows.map(row => row.token_hash)), new Set([hash(web), hash(mobile)]));
  const webLogout = await request('/api/presence/offline', web, { user_id: 999 });
  assert.deepEqual(webLogout.body.data, { online: true, activeSessions: 1 });
  assert.equal((await request('/protected', web)).status, 401);
  assert.equal((await request('/protected', mobile)).status, 200);
  assert.deepEqual((await request('/api/presence/offline', mobile, {})).body.data, { online: false, activeSessions: 0 });
  assert.equal((await presence.status(1)).online, false);
  const [[user]] = await pool.execute('SELECT is_active FROM users WHERE id=1');
  assert.equal(user.is_active, 1);
});

test('direct password logins on both clients are unique even within the same second', async () => {
  const [first, second] = await Promise.all([login(2), login(2)]);
  assert.notEqual(first, second);
  assert.equal((await status(first)).body.data.activeSessions, 2);
  assert.equal((await request('/api/presence/offline', first, {})).body.data.online, true);
  assert.equal((await request('/api/presence/heartbeat', second, {})).body.data.online, true);
});

test('browser closure, mobile force-close and lost connectivity expire through missing heartbeats', async () => {
  const web = await login(), mobile = await login();
  await pool.execute('UPDATE user_presence_sessions SET last_seen_at=UTC_TIMESTAMP()-INTERVAL 3 MINUTE WHERE token_hash=?', [hash(web)]);
  assert.deepEqual((await status(mobile)).body.data, { online: true, activeSessions: 1 });
  await pool.execute('UPDATE user_presence_sessions SET last_seen_at=UTC_TIMESTAMP()-INTERVAL 3 MINUTE WHERE token_hash=?', [hash(mobile)]);
  assert.equal((await status(mobile)).body.data.online, false);
  assert.equal((await request('/api/presence/heartbeat', mobile, {})).body.data.online, true, 'a still-valid session can reconnect');
});

test('token expiry overrides a fresh heartbeat; expired JWTs cannot update presence', async () => {
  const live = await login(2);
  await pool.execute('UPDATE user_presence_sessions SET expires_at=UTC_TIMESTAMP()-INTERVAL 1 SECOND WHERE token_hash=?', [hash(live)]);
  assert.equal((await presence.status(2)).online, false);
  assert.equal((await request('/api/presence/heartbeat', live, {})).status, 401);
  const expired = jwt.sign({ id: 2, role: 'adviser', email: 'presence2@evsu.edu.ph' }, process.env.JWT_SECRET, { expiresIn: -1, jwtid: crypto.randomUUID() });
  assert.equal((await request('/api/presence/heartbeat', expired, {})).status, 401);
  assert.equal((await presence.status(2)).online, false);
});

test('logout racing with heartbeats cannot resurrect a session or affect another login', async () => {
  const first = await login(), second = await login();
  await Promise.all([request('/api/presence/heartbeat', first, {}), request('/api/presence/offline', first, {})]);
  assert.equal((await request('/api/presence/heartbeat', first, {})).status, 401);
  assert.deepEqual((await status(second)).body.data, { online: true, activeSessions: 1 });
});

test('legacy tokens join presence securely; logout before the first heartbeat leaves a tombstone', async () => {
  const legacy = jwt.sign({ id: 1, role: 'student', email: 'presence1@evsu.edu.ph' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  assert.equal((await request('/api/presence/offline', legacy, {})).status, 200);
  assert.equal((await request('/api/presence/heartbeat', legacy, {})).status, 401);
  assert.equal((await presence.status(1)).online, false);
});

test('frequent heartbeats do not rewrite timestamps until the minimum write interval passes', async () => {
  const token = await login();
  await pool.execute('UPDATE user_presence_sessions SET last_seen_at=UTC_TIMESTAMP()-INTERVAL 10 SECOND WHERE token_hash=?', [hash(token)]);
  const [[before]] = await pool.execute('SELECT last_seen_at FROM user_presence_sessions WHERE token_hash=?', [hash(token)]);
  await request('/api/presence/heartbeat', token, {});
  const [[unchanged]] = await pool.execute('SELECT last_seen_at FROM user_presence_sessions WHERE token_hash=?', [hash(token)]);
  assert.equal(unchanged.last_seen_at.getTime(), before.last_seen_at.getTime());
  await pool.execute('UPDATE user_presence_sessions SET last_seen_at=UTC_TIMESTAMP()-INTERVAL 31 SECOND WHERE token_hash=?', [hash(token)]);
  await request('/api/presence/heartbeat', token, {});
  const [[updated]] = await pool.execute('SELECT last_seen_at FROM user_presence_sessions WHERE token_hash=?', [hash(token)]);
  assert(updated.last_seen_at.getTime() > before.last_seen_at.getTime());
});

test('presence rejects unauthenticated, inactive and unapproved accounts and ignores caller-supplied identities', async () => {
  for (const path of ['/api/presence/heartbeat', '/api/presence/offline']) assert.equal((await request(path, null, {})).status, 401);
  assert.equal((await request('/api/presence/me')).status, 401);
  for (const id of [4, 5, 6]) {
    assert.equal((await request('/api/auth/login', null, { email: `presence${id}@evsu.edu.ph`, password: 'password123' })).status, 403);
    assert.equal((await presence.status(id)).online, false);
  }
  const token = await login();
  await request('/api/presence/heartbeat', token, { user_id: 2, token_hash: 'forged', expires_at: '2099-01-01' });
  assert.equal((await presence.status(2)).online, false);
  await pool.execute('UPDATE users SET is_active=0 WHERE id=1');
  try {
    assert.equal((await request('/api/presence/heartbeat', token, {})).status, 401);
    assert.equal((await presence.status(1)).online, false);
  } finally { await pool.execute('UPDATE users SET is_active=1 WHERE id=1'); }
});

test('database failure is sanitized and does not report a successful heartbeat', async () => {
  const token = await login();
  const original = model.heartbeat;
  model.heartbeat = async () => { throw new Error('private connection details'); };
  try {
    const failed = await request('/api/presence/heartbeat', token, {});
    assert.equal(failed.status, 500);
    assert(!JSON.stringify(failed.body).includes('private connection'));
  } finally { model.heartbeat = original; }
});

test('bounded cleanup retains logout tombstones through token expiry and removes old expired sessions', async () => {
  const token = await login();
  await request('/api/presence/offline', token, {});
  await model.prune();
  assert.equal((await pool.execute('SELECT token_hash FROM user_presence_sessions WHERE token_hash=?', [hash(token)]))[0].length, 1);
  await pool.execute('UPDATE user_presence_sessions SET expires_at=UTC_TIMESTAMP()-INTERVAL 2 DAY WHERE token_hash=?', [hash(token)]);
  await model.prune();
  assert.equal((await pool.execute('SELECT token_hash FROM user_presence_sessions WHERE token_hash=?', [hash(token)]))[0].length, 0);
});
