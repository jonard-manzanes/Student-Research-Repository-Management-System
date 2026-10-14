const { test } = require('node:test');
const assert = require('node:assert/strict');
const { publicCard } = require('../src/services/publicRepositoryService');
const pool = require('../src/db/database');
require('node:test').after(() => pool.end());

test('public cards return only discovery fields and exclude confidential data', () => {
  const record = publicCard({ id: '1', title: 'Research', authors: ['Author'], year: 2026,
    department: 'Engineering', program: 'BS', abstract: 'Abstract', keywords: ['energy'],
    source_type: 'student_submission', approved_at: '2026-10-15',
    members: [{ id: 99, email: 'private@example.invalid' }], file_url: 'private-storage', remarks: 'Private review', adviser: 'Private adviser' });
  assert.deepEqual(Object.keys(record).sort(), ['id','title','authors','year','department','program','abstract','keywords','historical','addedAt'].sort());
  assert.equal(record.historical, false);
  assert.equal(record.addedAt, '2026-10-15');
});
