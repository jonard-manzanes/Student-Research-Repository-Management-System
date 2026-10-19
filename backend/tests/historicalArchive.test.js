const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { Readable } = require('node:stream');
const mysql = require('mysql2/promise');
const express = require('express');
const jwt = require('jsonwebtoken');
const PDFDocument = require('pdfkit');
require('dotenv').config({ quiet: true });
const source = require('../src/db/database');
const database = 'rrms_archive_test_' + randomBytes(8).toString('hex');
let admin, pool, server, base, created = false, service, catalog, bytes;
const objects = new Map();
const input = (title, accessLevel = 'public_metadata', publicationAuthorized = true) => ({ title, abstract: 'Original historical abstract',
  keywords: ['energy', 'solar'], authors: ['Original Author'], adviserName: 'Original Adviser', headName: 'Original Head',
  researchYear: 2020, departmentId: 1, programId: 1, accessLevel, publicationAuthorized });
async function makePdf(text) {
  return new Promise(resolve => {
    const pdf = new PDFDocument(); const chunks = [];
    pdf.on('data', c => chunks.push(c)); pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.text(text); pdf.end();
  });
}
async function importRecord(title, access = 'public_metadata', permission = true) {
  const draft = await service.create(1, input(title, access, permission));
  const buffer = await makePdf(title);
  await service.upload(1, draft.id, { buffer, mimetype: 'application/pdf', originalname: 'original.pdf' });
  return service.complete(1, draft.id);
}
before(async () => {
  admin = await source.getConnection();
  const definitions = [];
  for (const table of ['departments','programs','users','manuscripts','manuscript_members','manuscript_versions','reviews','activity_logs','manuscript_verifications']) {
    const [rows] = await admin.query('SHOW CREATE TABLE ' + table); definitions.push(rows[0]['Create Table']);
  }
  await admin.query('CREATE DATABASE ' + database); created = true; await admin.query('USE ' + database);
  for (const definition of definitions) await admin.query(definition);
  await require('../scripts/migrateHistoricalImports')(admin);
  await require('../scripts/migrateHistoricalImports')(admin);
  await require('../scripts/migrateDuplicateManuscripts')(admin);
  await admin.query("INSERT INTO departments(id,name) VALUES (1,'Engineering')");
  await admin.query("INSERT INTO programs(id,department_id,name,code) VALUES (1,1,'Engineering Program','EP')");
  await admin.query("INSERT INTO users(id,first_name,last_name,email,password_hash,role,is_active,department_id,program_id) VALUES (1,'Import','Admin','admin@example.invalid','unused','admin',1,1,1),(2,'Inactive','Admin','inactive@example.invalid','unused','admin',0,1,1),(3,'Normal','Student','student@example.invalid','unused','student',1,1,1)");
  pool = mysql.createPool({ host: process.env.DB_HOST, port: process.env.DB_PORT || 3306, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database, connectionLimit: 8 });
  require.cache[require.resolve('../src/db/database')].exports = pool;
  require.cache[require.resolve('../src/services/r2Service')] = { id: require.resolve('../src/services/r2Service'), loaded: true, exports: {
    uploadPdf: async (file, key) => { objects.set(key, Buffer.from(file.buffer)); return key; },
    deletePdf: async key => objects.delete(key), getPdfObject: async key => ({ Body: Readable.from([objects.get(key)]) }),
  } };
  process.env.PUBLIC_APP_ORIGIN = 'https://repository.example.invalid'; process.env.JWT_SECRET = 'archive-fixture';
  service = require('../src/services/historicalImportService'); catalog = require('../src/services/publicRepositoryService');
  const app = express(); app.use(express.json());
  app.use('/api/admin/repository', require('../src/routes/historicalImportRoutes'));
  app.use('/api/public/repository', require('../src/routes/publicRepositoryRoutes'));
  app.get('/api/repository/verify/:code', require('../src/controllers/publicVerificationController').verify);
  app.use((error, req, res, next) => res.status(error.statusCode || 500).json({ success: false, message: error.message }));
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  bytes = await makePdf('Existing student manuscript');
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (pool) await pool.end();
  if (created && /^rrms_archive_test_[a-f0-9]{16}$/.test(database)) await admin.query('DROP DATABASE ' + database);
  if (admin) admin.release(); await source.end();
});
test('completed import archives and publishes metadata, restricts its PDF, creates unique QR and records audit without academic reviews', async () => {
  const draft = await service.create(1, input('Historical Solar Archive'));
  assert.equal((await catalog.catalog()).length, 0);
  await assert.rejects(service.complete(1, draft.id), { statusCode: 409 });
  await service.upload(1, draft.id, { buffer: bytes, mimetype: 'application/pdf', originalname: 'original.pdf' });
  assert.equal((await catalog.catalog()).length, 0);
  const record = await service.complete(1, draft.id);
  assert.equal(record.status, 'archived'); assert.equal(record.imported_by, 1); assert(record.imported_at);
  assert(record.verification_id); assert.equal(record.historical_qr_available, 1);
  const qrUrl = `${base}/api/admin/repository/${record.id}/qr`;
  assert.equal((await fetch(qrUrl)).status, 401);
  const adminToken = jwt.sign({ id: 1, role: 'admin', email: 'admin@example.invalid' }, process.env.JWT_SECRET);
  const qrResponse = await fetch(qrUrl, { headers: { Authorization: `Bearer ${adminToken}` } });
  assert.equal(qrResponse.status, 200); assert.match((await qrResponse.json()).data.qr_svg, /<svg/);
  const [reviews] = await pool.execute('SELECT id FROM reviews WHERE manuscript_version_id IN (SELECT id FROM manuscript_versions WHERE manuscript_id=?)', [record.id]);
  assert.equal(reviews.length, 0);
  const records = await catalog.catalog(); assert.equal(records.length, 1);
  assert.equal(records[0].headName, 'Original Head'); assert.equal(records[0].adviser, 'Original Adviser');
  assert.deepEqual(records[0].authors, ['Original Author']); assert.deepEqual(records[0].keywords, ['energy', 'solar']);
  assert.equal(records[0].publicPdf, false); assert.equal(records[0].archiveStatus, 'Archived');
  const response = await fetch(`${base}/api/public/repository/${record.id}/file?download=1`);
  assert.equal(response.status, 404);
  const institutionalFile = await require('../src/models/studentRepositoryModel').file(record.id, pool);
  assert.equal(institutionalFile.file_name, 'original.pdf');
  const verify = await fetch(`${base}/api/repository/verify/${record.verification_id}`);
  assert.equal(verify.status, 200); const result = (await verify.json()).data;
  assert.equal(result.archive_status, 'Archived'); assert.match(result.verification_scope, /Not approved/);
  assert.equal(result.approval_status, undefined);
  const [logs] = await pool.execute("SELECT user_id FROM activity_logs WHERE manuscript_id=? AND action='historical_import_archived'", [record.id]);
  assert.equal(logs[0].user_id, 1);
  assert.equal((await service.complete(1, record.id)).verification_id, record.verification_id);
});
test('legacy access choices normalize to the student policy; permission still gates public metadata and all PDFs remain protected', async () => {
  for (const [access, permission] of [['institutional', true], ['public', false], ['public_metadata', true]]) {
    const record = await importRecord(`Restricted ${access} ${permission}`, access, permission);
    assert.equal(record.status, 'archived'); assert(record.verification_id);
    const publicRecords = await catalog.catalog();
    assert.equal(publicRecords.some(r => r.id === String(record.id)), permission);
    assert.equal((await fetch(`${base}/api/public/repository/${record.id}/file`)).status, 404);
  }
});
test('metadata corrections preserve QR and can withdraw public metadata permission', async () => {
  const record = await importRecord('Correctable historical record');
  const updated = await service.correct(1, record.id, { ...input(record.title, 'public_metadata', false), correctionReason: 'Restrict access', metadataRevision: record.metadata_revision });
  assert.equal(updated.status, 'archived'); assert.equal(updated.verification_id, record.verification_id);
  assert(!(await catalog.catalog()).some(r => r.id === String(record.id)));
  assert.equal((await fetch(`${base}/api/public/repository/${record.id}/file`)).status, 404);
});
test('duplicate normalized titles and matching PDF bytes across existing records are blocked', async () => {
  await assert.rejects(service.create(1, input('HISTORICAL SOLAR ARCHIVE!')), { statusCode: 409 });
  const draft = await service.create(1, input('Different title same PDF'));
  await assert.rejects(service.upload(1, draft.id, { buffer: bytes, mimetype: 'application/pdf', originalname: 'same.pdf' }), { statusCode: 409 });
  await pool.execute("INSERT INTO manuscripts(title,source_type,status,student_id) VALUES ('Student Existing Research','student_submission','draft',3)");
  await assert.rejects(service.create(1, input('Student Existing Research')), { statusCode: 409 });
  const results = await Promise.allSettled([service.create(1, input('Concurrent historical title')), service.create(1, input('Concurrent historical title'))]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
});
test('completion enforces admin authorization and rejects student manuscripts', async () => {
  await assert.rejects(service.create(2, input('Inactive admin import')), { statusCode: 403 });
  const [rows] = await pool.execute("SELECT id FROM manuscripts WHERE source_type='student_submission' LIMIT 1");
  await assert.rejects(service.complete(1, rows[0].id), { statusCode: 409 });
  const path = `${base}/api/admin/repository/historical/${rows[0].id}/complete`;
  assert.equal((await fetch(path, { method: 'POST' })).status, 401);
  const token = jwt.sign({ id: 3, role: 'student', email: 'student@example.invalid' }, process.env.JWT_SECRET);
  assert.equal((await fetch(path, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })).status, 403);
});
test('QR configuration failure leaves the import unpublished and allows completion after correction', async () => {
  const draft = await service.create(1, input('Missing QR origin archive'));
  await service.upload(1, draft.id, { buffer: await makePdf('Missing QR origin'), mimetype: 'application/pdf', originalname: 'original.pdf' });
  const origin = process.env.PUBLIC_APP_ORIGIN;
  try {
    delete process.env.PUBLIC_APP_ORIGIN;
    await assert.rejects(service.complete(1, draft.id), { statusCode: 503 });
    assert(!(await catalog.catalog()).some(r => r.id === String(draft.id)));
    const [rows] = await pool.execute('SELECT status FROM manuscripts WHERE id=?', [draft.id]);
    assert.equal(rows[0].status, 'draft');
  } finally { process.env.PUBLIC_APP_ORIGIN = origin; }
  assert.equal((await service.complete(1, draft.id)).status, 'archived');
});
test('existing student version hashes block historical reuse without changing the student record', async () => {
  const studentBytes = await makePdf('Student original PDF bytes');
  const hash = require('node:crypto').createHash('sha256').update(studentBytes).digest('hex');
  const [rows] = await pool.execute("SELECT id FROM manuscripts WHERE source_type='student_submission' LIMIT 1");
  await pool.execute("INSERT INTO manuscript_versions(manuscript_id,version_number,file_name,file_url,uploaded_by,document_sha256,status) VALUES (?,1,'student.pdf','private-student-object',3,?,'submitted')", [rows[0].id, hash]);
  const draft = await service.create(1, input('Different historical title student bytes'));
  await assert.rejects(service.upload(1, draft.id, { buffer: studentBytes, mimetype: 'application/pdf', originalname: 'original.pdf' }), { statusCode: 409 });
  const [student] = await pool.execute('SELECT status FROM manuscripts WHERE id=?', [rows[0].id]);
  assert.equal(student[0].status, 'draft');
});
test('legacy drafts without an original department head cannot complete', async () => {
  const draft = await service.create(1, input('Legacy missing department head'));
  await pool.execute('UPDATE historical_imports SET head_name=NULL WHERE manuscript_id=?', [draft.id]);
  await assert.rejects(service.complete(1, draft.id), { statusCode: 400 });
  const [rows] = await pool.execute('SELECT status FROM manuscripts WHERE id=?', [draft.id]);
  assert.equal(rows[0].status, 'draft');
});
