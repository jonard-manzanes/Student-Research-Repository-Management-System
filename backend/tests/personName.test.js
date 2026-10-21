const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { capitalizePersonName } = require('../src/utils/personName');
const users = require('../src/models/userModel');
const db = require('../src/db/database');

test('capitalizes mixed-case, multi-part, accented, hyphenated and apostrophe names', () => {
  for (const [input, expected] of [
    [' jUAN cARLOS ', 'Juan Carlos'],
    ['DELA CRUZ', 'Dela Cruz'],
    ['MARÍA-JOSÉ', 'María-José'],
    ["o'NEIL", "O'Neil"],
    ['李 明', '李 明'],
  ]) assert.equal(capitalizePersonName(input), expected);
});

test('registration inserts capitalized names for both students and advisers', async () => {
  const original = db.execute;
  try {
    for (const role of ['student', 'adviser']) {
      let saved;
      db.execute = async (sql, values) => { saved = values; return [{ insertId: 7 }]; };
      assert.equal(await users.create({ firstName: '  aNA mARIE ', lastName: 'DELA CRUZ', email: 'ana@evsu.edu.ph', passwordHash: 'hash', role }), 7);
      assert.deepEqual(saved.slice(0, 2), ['Ana Marie', 'Dela Cruz']);
      assert.equal(saved[4], role);
      assert.equal(saved[8], role === 'adviser' ? 'pending' : 'approved');
    }
  } finally { db.execute = original; }
});

after(() => db.end());
