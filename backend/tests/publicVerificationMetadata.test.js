const { test } = require('node:test');
const assert = require('node:assert/strict');
const { studentVerification } = require('../src/models/publicVerificationModel');
test('student verification returns academic metadata without private account fields', async () => {
  const connection = { execute: async sql => {
    if (sql.includes('FROM manuscript_verifications')) {
      assert.match(sql, /d.id = student.department_id/);
      assert.match(sql, /p.id = student.program_id/);
      assert.match(sql, /adviser.id = m.adviser_id/);
      return [[{manuscript_id:1,student_id:2,title:'Test',approved_at:'2026-10-20',department:'Engineering',program:'Computing',adviser_name:'Adviser',research_year:2026}]];
    }
    return [[{first_name:'Test',last_name:'Author'}]];
  }};
  const record = await studentVerification('code', connection);
  assert.equal(record.department,'Engineering'); assert.equal(record.program,'Computing');
  assert.equal(record.adviser_name,'Adviser'); assert.equal(record.research_year,2026);
  assert.equal(record.student_id,undefined);
});
test('ineligible verification still returns no record', async () => {
  assert.equal(await studentVerification('code',{execute:async()=>[[]]}),null);
});

test('historical verification returns saved import metadata', async () => {
  const db = require('../src/db/database');
  const original = db.execute;
  try {
    db.execute = async sql => {
      assert.match(sql,/d.id=h.department_id/); assert.match(sql,/p.id=h.program_id/);
      assert.match(sql,/h.adviser_name/);
      return [[{title:'Archive',department:'Engineering',program:'Computing',adviser_name:'Historical Adviser',research_year:2025}]];
    };
    const record = await require('../src/services/historicalImportService').publicVerification('f915d822-5fc2-4b41-a179-db2a372073e8');
    assert.equal(record.department,'Engineering'); assert.equal(record.program,'Computing');
    assert.equal(record.adviser_name,'Historical Adviser'); assert.equal(record.research_year,2025);
    assert.equal(record.source_type,'historical_import');
  } finally { db.execute = original; await db.end(); }
});
