const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const mysql = require('mysql2/promise');
const express = require('express');
const jwt = require('jsonwebtoken');
require('dotenv').config({ quiet: true });
const sourcePool = require('../src/db/database');
const database = 'rrms_photo_test_' + crypto.randomBytes(8).toString('hex');
const objects = new Map();
let admin, pool, server, base, created = false;
const token = (id, role = 'student') => jwt.sign({ id, role, email: 'fixture@example.invalid' }, process.env.JWT_SECRET, { expiresIn: '10m' });
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 2)]);
function upload(id, bytes, name = 'photo.png', type = 'image/png') {
  const form = new FormData();
  form.append('photo', new Blob([bytes], { type }), name);
  return fetch(base + '/api/profile/photo', { method: 'PUT', headers: { Authorization: 'Bearer ' + token(id) }, body: form });
}
const keyOf = async id => (await pool.query('SELECT profile_photo_key FROM users WHERE id = ?', [id]))[0][0].profile_photo_key;

before(async () => {
  admin = await sourcePool.getConnection();
  const definitions = [];
  for (const name of ['departments', 'programs', 'users']) {
    const [rows] = await admin.query('SHOW CREATE TABLE ' + name); definitions.push(rows[0]['Create Table']);
  }
  await admin.query('CREATE DATABASE ' + database); created = true;
  await admin.query('USE ' + database);
  for (const definition of definitions) await admin.query(definition);
  await require('../scripts/migrateProfilePhotos')(admin);
  await require('../scripts/migrateProfilePhotos')(admin); // Idempotence.
  for (const [id, role, active] of [[1, 'student', 1], [2, 'adviser', 1], [3, 'student', 0]]) await admin.execute(
    "INSERT INTO users(id,first_name,last_name,email,password_hash,role,is_active) VALUES (?,'Fixture','Account',?,'unused',?,?)", [id, `photo${id}@example.invalid`, role, active]);
  pool = mysql.createPool({ host: process.env.DB_HOST, port: process.env.DB_PORT || 3306, user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database, connectionLimit: 4 });
  require.cache[require.resolve('../src/db/database')].exports = pool;
  require.cache[require.resolve('../src/services/r2Service')] = { id: require.resolve('../src/services/r2Service'), filename: require.resolve('../src/services/r2Service'), loaded: true,
    exports: {
      uploadObject: async (buffer, key, contentType) => { objects.set(key, { buffer, contentType }); },
      getObjectByKey: async key => ({ Body: Readable.from([objects.get(key).buffer]) }),
      deleteObject: async key => { objects.delete(key); },
    } };
  process.env.JWT_SECRET = 'photo-integration-tests-only';
  const app = express(); app.use(express.json());
  app.use('/api/profile/photo', require('../src/routes/profilePhotoRoutes'));
  app.use((error, req, res, next) => res.status(500).json({ success: false, message: 'An internal server error occurred' }));
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (pool) await pool.end();
  // Only the isolated database created above is removed; source records are untouched.
  if (created && /^rrms_photo_test_[a-f0-9]{16}$/.test(database)) await admin.query('DROP DATABASE ' + database);
  if (admin) admin.release(); await sourcePool.end();
});

test('profile photo endpoints require a token and an active account', async () => {
  assert.equal((await fetch(base + '/api/profile/photo')).status, 401);
  assert.equal((await upload(3, png)).status, 404);
  assert.equal((await fetch(base + '/api/profile/photo', { headers: { Authorization: 'Bearer ' + token(1) } })).status, 404); // No photo yet.
});

test('uploads are validated by file signature and size, not by name or MIME type', async () => {
  const disguised = await upload(1, Buffer.from('%PDF-1.7 not an image at all'), 'photo.png', 'image/png');
  assert.equal(disguised.status, 400);
  assert.match((await disguised.json()).message, /JPEG, PNG or WebP/);
  const oversized = await upload(1, Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024)]));
  assert.equal(oversized.status, 400);
  assert.match((await oversized.json()).message, /2 MB/);
  assert.equal(await keyOf(1), null);
  assert.equal(objects.size, 0);
});

test('replacing and removing a photo keeps one private R2 object per user and serves it only to its owner', async () => {
  assert.equal((await upload(1, png)).status, 200);
  const first = await keyOf(1);
  assert.match(first, /^profile-photos\/1\/[0-9a-f-]{36}\.png$/);
  const response = await fetch(base + '/api/profile/photo', { headers: { Authorization: 'Bearer ' + token(1) } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
  assert.equal((await fetch(base + '/api/profile/photo', { headers: { Authorization: 'Bearer ' + token(2, 'adviser') } })).status, 404); // Another user's photo is never returned.

  assert.equal((await upload(1, jpeg, 'renamed.png', 'image/png')).status, 200);
  const second = await keyOf(1);
  assert.match(second, /\.jpg$/);
  assert.deepEqual([...objects.keys()], [second]); // Previous object deleted.

  const removed = await fetch(base + '/api/profile/photo', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token(1) } });
  assert.equal(removed.status, 200);
  assert.equal(await keyOf(1), null);
  assert.equal(objects.size, 0);
});
