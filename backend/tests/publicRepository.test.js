const { test } = require('node:test');
const assert = require('node:assert/strict');
const { publicCard } = require('../src/services/publicRepositoryService');
const pool = require('../src/db/database');
require('node:test').after(() => pool.end());

test('public cards return only discovery fields and exclude confidential data', () => {
  const record = publicCard({ id: '1', title: 'Research', authors: ['Author'], year: 2026,
    department: 'Engineering', program: 'BS', abstract: 'Abstract', keywords: ['energy'],
    source_type: 'student_submission', approved_at: '2026-10-15',
    members: [{ id: 99, email: 'private@example.invalid' }], file_url: 'private-storage', remarks: 'Private review', adviser: 'Rafael Mendoza', adviser_id: 7, adviser_email: 'adviser@example.invalid' });
  assert.deepEqual(Object.keys(record).sort(), ['id','title','authors','adviser','year','department','program','abstract','keywords','historical','addedAt'].sort());
  assert.equal(record.adviser, 'Rafael Mendoza');
  assert.equal(record.historical, false);
  assert.equal(record.addedAt, '2026-10-15');
});

test('public cards return a null adviser when none is recorded', () => {
  for (const adviser of [undefined, null, '', '   ']) assert.equal(publicCard({ id: '2', authors: [], adviser }).adviser, null);
});
