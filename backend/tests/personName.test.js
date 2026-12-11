const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { capitalizePersonName, formatPersonName } = require('../src/utils/personName');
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

test('formats single and multiple given names with middle initials correctly', () => {
  assert.equal(formatPersonName('Jonard G Manzanes'), 'Jonard G. Manzanes');
  assert.equal(formatPersonName('Jonard Paul G Manzanes'), 'Jonard Paul G. Manzanes');
  assert.equal(formatPersonName('Jonard Paul G. Manzanes'), 'Jonard Paul G. Manzanes');
});

test('registration inserts capitalized names for both students and advisers', async () => {
  const original = db.execute;
  try {
    for (const role of ['student', 'adviser']) {
      let saved;
      db.execute = async (sql, values) => { saved = values; return [{ insertId: 7 }]; };
      assert.equal(await users.create({ firstName: '  aNA mARIE ', lastName: 'DELA CRUZ', email: 'ana@evsu.edu.ph', passwordHash: 'hash', role }), 7);
      assert.equal(saved[0], 'Ana Marie');
      assert.equal(saved[1], null);
      assert.equal(saved[2], 'Dela Cruz');
      assert.equal(saved[5], role);
      assert.equal(saved[9], role === 'adviser' ? 'pending' : 'approved');
    }
  } finally { db.execute = original; }
});

after(() => db.end());
