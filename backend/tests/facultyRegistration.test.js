const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db/database');
const users = require('../src/models/userModel');
const verification = require('../src/services/emailVerificationService');
const controller = require('../src/controllers/authController');
const { accountError } = require('../src/utils/accountStatus');
after(() => db.end());

test('faculty registration persists the selected role and never assigns a program', async () => {
  const originals = [db.execute, users.findByEmail, users.create, users.findSafeById, verification.issue];
  try {
    db.execute = async () => [[{ id: 1 }]];
    users.findByEmail = async () => null;
    verification.issue = async () => {};
    for (const role of ['adviser', 'department_head']) {
      let saved;
      users.create = async input => { saved = input; return 9; };
      users.findSafeById = async () => ({ id: 9, role, is_active: 1, account_status: role === 'adviser' ? 'pending' : 'approved' });
      const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
      await controller.register({ body: { first_name: 'Ana', last_name: 'Cruz', email: 'ana@evsu.edu.ph', password: 'Password123!', department_id: 1, role } }, res);
      assert.equal(res.code, 201);
      assert.equal(saved.role, role);
      assert.equal(saved.programId, null);
      assert.equal(res.body.data.user.role, role);
    }
  } finally { [db.execute, users.findByEmail, users.create, users.findSafeById, verification.issue] = originals; }
});

test('self-registered heads require no approval and are inserted unverified', async () => {
  const original = db.execute;
  try {
    let saved;
    db.execute = async (sql, values) => { assert.match(sql, /NULL/); saved = values; return [{ insertId: 9 }]; };
    await users.create({ firstName: 'Ana', lastName: 'Cruz', email: 'ana@evsu.edu.ph', passwordHash: 'hash', role: 'department_head', departmentId: 1 });
    assert.equal(saved[5], 'department_head');
    assert.equal(saved.at(-1), 'approved');
    assert.equal(accountError({ role: 'department_head', account_status: 'approved' }), null);
  } finally { db.execute = original; }
});

test('startup migration releases only pending heads without changing email verification', async () => {
  const migrate = require('../scripts/migrateAdviserAccounts');
  const updates = [];
  await migrate({ query: async sql => {
    if (sql.startsWith('UPDATE')) { updates.push(sql); return [{}]; }
    return [[{ present: true }]];
  } });
  assert.deepEqual(updates, ["UPDATE users SET account_status='approved' WHERE role='department_head' AND account_status='pending'"]);
});
