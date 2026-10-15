const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
require('dotenv').config({ quiet: true });
const pool = require('../src/db/database');
const pushTokenModel = require('../src/models/pushTokenModel');
const push = require('../src/services/pushNotificationService');
const validation = require('../src/validators/pushTokenValidation');

const database = 'rrms_push_test_' + require('node:crypto').randomBytes(8).toString('hex');
const TOKEN_A = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';
const TOKEN_B = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]';
let connection, server, base, created = false;

before(async () => {
  connection = await pool.getConnection();
  const definitions = [];
  for (const table of ['departments', 'programs', 'users', 'manuscripts', 'notifications']) {
    const [rows] = await connection.query('SHOW CREATE TABLE ' + table);
    definitions.push(rows[0]['Create Table']);
  }
  await connection.query('CREATE DATABASE ' + database); created = true;
  await connection.query('USE ' + database);
  for (const definition of definitions) await connection.query(definition);
  // Start from the pre-push schema even if the source database was migrated.
  const [pushColumns] = await connection.query("SHOW COLUMNS FROM notifications LIKE 'push%'");
  if (pushColumns.length) await connection.query("ALTER TABLE notifications DROP INDEX notifications_push_pending, DROP INDEX notifications_push_claim, DROP COLUMN pushed_at, DROP COLUMN push_claim");
  for (const [id, role, active] of [[1, 'student', 1], [2, 'adviser', 1], [3, 'department_head', 0]])
    await connection.execute("INSERT INTO users(id,first_name,last_name,email,password_hash,role,is_active) VALUES (?,'Test',?,?,'unused',?,?)", [id, 'User ' + id, id + '@example.invalid', role, active]);
  await connection.query("INSERT INTO notifications(user_id,title,message) VALUES (1,'Old notice','Existed before push')");
  await require('../scripts/migratePushNotifications')(connection);
  await require('../scripts/migratePushNotifications')(connection); // idempotent

  const app = express(); app.use(express.json());
  app.use('/api/push-tokens', require('../src/routes/pushTokenRoutes'));
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (created && /^rrms_push_test_[a-f0-9]{16}$/.test(database)) await connection.query('DROP DATABASE ' + database);
  if (connection) connection.release();
  await pool.end();
});

function fakeExpo(tickets = () => ({ status: 'ok', id: 'ticket' })) {
  const sent = [];
  const fetchImpl = async (url, init) => {
    assert.equal(url, push.EXPO_PUSH_URL);
    const batch = JSON.parse(init.body);
    sent.push(...batch);
    return { ok: true, json: async () => ({ data: batch.map(tickets) }) };
  };
  return { sent, fetchImpl };
}

test('existing notifications are marked as pushed by the migration', async () => {
  const [rows] = await connection.query("SELECT pushed_at FROM notifications WHERE title='Old notice'");
  assert.ok(rows[0].pushed_at, 'old notices must never be pushed');
});

test('token validation accepts Expo tokens only', () => {
  assert.deepEqual(validation.register({ token: TOKEN_A, platform: 'android' }), { token: TOKEN_A, platform: 'android' });
  assert.throws(() => validation.register({ token: 'not-a-token', platform: 'android' }), /valid Expo push token/);
  assert.throws(() => validation.register({ token: TOKEN_A, platform: 'web' }), /ios or android/);
  assert.throws(() => validation.token(null), /valid Expo push token/);
});

test('push token routes require a mobile account and a valid body', async () => {
  const sign = role => jwt.sign({ id: 1, role, email: 'x@example.invalid' }, process.env.JWT_SECRET, { expiresIn: '5m' });
  let response = await fetch(base + '/api/push-tokens', { method: 'POST' });
  assert.equal(response.status, 401);
  response = await fetch(base + '/api/push-tokens', { method: 'POST', headers: { Authorization: 'Bearer ' + sign('administrator'), 'Content-Type': 'application/json' }, body: JSON.stringify({ token: TOKEN_A, platform: 'ios' }) });
  assert.equal(response.status, 403);
  response = await fetch(base + '/api/push-tokens', { method: 'POST', headers: { Authorization: 'Bearer ' + sign('student'), 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'bad', platform: 'ios' }) });
  assert.equal(response.status, 400);
});

test('tokens are saved per device, move between accounts and can be removed', async () => {
  await pushTokenModel.save(1, TOKEN_A, 'android', connection);
  await pushTokenModel.save(1, TOKEN_A, 'android', connection);
  let [rows] = await connection.query('SELECT user_id FROM push_tokens WHERE token=?', [TOKEN_A]);
  assert.deepEqual(rows.map(r => r.user_id), [1]);
  await pushTokenModel.save(2, TOKEN_A, 'android', connection);
  [rows] = await connection.query('SELECT user_id FROM push_tokens WHERE token=?', [TOKEN_A]);
  assert.deepEqual(rows.map(r => r.user_id), [2]);
  assert.equal(await pushTokenModel.remove(1, TOKEN_A, connection), 0, 'another account cannot remove it');
  assert.equal(await pushTokenModel.remove(2, TOKEN_A, connection), 1);
});

test('new notifications are pushed once to the recipient devices only', async () => {
  await pushTokenModel.save(1, TOKEN_A, 'android', connection);
  await pushTokenModel.save(3, TOKEN_B, 'ios', connection); // inactive account
  await connection.query("INSERT INTO notifications(user_id,manuscript_id,title,message) VALUES (1,NULL,'Revision requested','Please revise.'),(2,NULL,'For adviser','No device.'),(3,NULL,'Inactive','Should not send.')");
  const expo = fakeExpo();
  assert.equal(await push.dispatchPending({ connection, fetchImpl: expo.fetchImpl }), 1);
  assert.deepEqual(expo.sent.map(m => [m.to, m.title, m.body]), [[TOKEN_A, 'Revision requested', 'Please revise.']]);
  assert.deepEqual(Object.keys(expo.sent[0].data), ['notificationId', 'manuscriptId']);
  const again = fakeExpo();
  assert.equal(await push.dispatchPending({ connection, fetchImpl: again.fetchImpl }), 0);
  assert.equal(again.sent.length, 0, 'claimed notifications are never re-sent');
});

test('day-old unsent notifications are skipped and unregistered devices removed', async () => {
  await connection.query("INSERT INTO notifications(user_id,title,message,created_at) VALUES (1,'Stale','Too old',NOW() - INTERVAL 2 DAY)");
  await connection.query("INSERT INTO notifications(user_id,title,message) VALUES (1,'Fresh','New')");
  const expo = fakeExpo(() => ({ status: 'error', details: { error: 'DeviceNotRegistered' } }));
  await push.dispatchPending({ connection, fetchImpl: expo.fetchImpl });
  assert.deepEqual(expo.sent.map(m => m.title), ['Fresh']);
  const [rows] = await connection.query('SELECT token FROM push_tokens WHERE token=?', [TOKEN_A]);
  assert.equal(rows.length, 0);
});
