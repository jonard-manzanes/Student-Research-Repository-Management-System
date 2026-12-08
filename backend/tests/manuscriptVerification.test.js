const { test, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const qrcode = require('qrcode');
const db = require('../src/db/database');
const service = require('../src/services/manuscriptVerificationService');
after(() => db.end());
const approvedPdf = require('../src/services/approvedPdfService');
const createPdf = approvedPdf.create;
beforeEach(() => { approvedPdf.create = async () => ({ key: 'approved/file.pdf', checksum: 'b'.repeat(64), originalHash: 'a'.repeat(64) }); });
afterEach(() => { approvedPdf.create = createPdf; });

test('generation stores an approved PDF, SVG and unique URL for the exact approved version', async () => {
  const origin = process.env.PUBLIC_APP_ORIGIN;
  process.env.PUBLIC_APP_ORIGIN = 'https://repository.example';
  const inserts = [];
  let expectedVersion = 42;
  const connection = { execute: async (sql, values) => {
    if (sql.startsWith('SELECT v.id')) { assert.deepEqual(values, [expectedVersion]); return [[{ id: expectedVersion }]]; }
    if (sql.startsWith('SELECT manuscript_version_id')) return [[]];
    if (sql.startsWith('UPDATE manuscript_versions')) return [{ affectedRows: 1 }];
    assert.match(sql, /INSERT INTO manuscript_verifications/);
    inserts.push(values); return [{ affectedRows: 1 }];
  } };
  try {
    const result = await service.generateForApprovedVersion(connection, 42);
    expectedVersion = 43;
    const second = await service.generateForApprovedVersion(connection, 43);
    assert.equal(result.manuscript_version_id, 42);
    assert.match(result.verification_id, /^[0-9a-f-]{36}$/);
    assert.notEqual(result.verification_id, second.verification_id);
    assert.equal(result.verification_url, 'https://repository.example/verify?code=' + result.verification_id);
    assert.deepEqual(inserts[0].slice(0, 3), [42, result.verification_id, result.verification_url]);
    assert.match(inserts[0][3], /<svg/);
  } finally {
    if (origin === undefined) delete process.env.PUBLIC_APP_ORIGIN; else process.env.PUBLIC_APP_ORIGIN = origin;
  }
});

test('existing records are reused without generating or inserting another QR', async () => {
  const record = { manuscript_version_id: 42, verified_pdf_object_key: 'approved/file.pdf', verification_id: 'existing', verification_url: 'https://repository.example/verify?code=existing' };
  const connection = { execute: async sql => {
    if (sql.startsWith('SELECT v.id')) return [[{ id: 42 }]];
    if (sql.startsWith('SELECT manuscript_version_id')) return [[record]];
    assert.fail('Existing verification must not be inserted again');
  } };
  assert.deepEqual(await service.generateForApprovedVersion(connection, 42), record);
});

test('unapproved, historical or noncurrent versions cannot generate verification', async () => {
  const connection = { execute: async sql => {
    assert.match(sql, /m.source_type = 'student_submission'/);
    assert.match(sql, /r.reviewer_role = 'department_head'/);
    assert.match(sql, /v.version_number = m.current_version/);
    return [[]];
  } };
  await assert.rejects(service.generateForApprovedVersion(connection, 42), { statusCode: 409 });
});

test('missing or invalid origins fail before any QR insert', async () => {
  const origin = process.env.PUBLIC_APP_ORIGIN;
  const connection = { execute: async sql => {
    if (sql.startsWith('SELECT v.id')) return [[{ id: 42 }]];
    if (sql.startsWith('SELECT manuscript_version_id')) return [[]];
    assert.fail('Invalid origin must not produce an insert');
  } };
  try {
    for (const value of ['', 'invalid', 'file:///tmp', 'https://name:password@example.com', 'https://example.com/subpath', 'https://example.com?x=1']) {
      process.env.PUBLIC_APP_ORIGIN = value;
      await assert.rejects(service.generateForApprovedVersion(connection, 42), { statusCode: 503 });
    }
  } finally {
    if (origin === undefined) delete process.env.PUBLIC_APP_ORIGIN; else process.env.PUBLIC_APP_ORIGIN = origin;
  }
});

test('QR encoding and database insert failures propagate to the approval transaction', async () => {
  const origin = process.env.PUBLIC_APP_ORIGIN, encode = qrcode.toString;
  process.env.PUBLIC_APP_ORIGIN = 'https://repository.example';
  let insertFailure = false;
  const connection = { execute: async sql => {
    if (sql.startsWith('SELECT v.id')) return [[{ id: 42 }]];
    if (sql.startsWith('SELECT manuscript_version_id')) return [[]];
    if (insertFailure) throw new Error('Database unavailable');
    assert.fail('Encoding failed before insert');
  } };
  try {
    qrcode.toString = async () => { throw new Error('QR encoding failed'); };
    await assert.rejects(service.generateForApprovedVersion(connection, 42), /QR encoding failed/);
    qrcode.toString = encode; insertFailure = true;
    await assert.rejects(service.generateForApprovedVersion(connection, 42), /Database unavailable/);
  } finally {
    qrcode.toString = encode;
    if (origin === undefined) delete process.env.PUBLIC_APP_ORIGIN; else process.env.PUBLIC_APP_ORIGIN = origin;
  }
});
