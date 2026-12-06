const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const users = require('../src/models/userModel');
const codes = require('../src/services/loginCodeService');
const controller = require('../src/controllers/authController');
const { validateRegistration } = require('../src/utils/authValidation');
const { accountError } = require('../src/utils/accountStatus');
const db = require('../src/db/database');
const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });

test('public registration restricts roles, preserves student program selection and accepts department-only advisers', () => {
  const input = { first_name: 'Test', last_name: 'User', email: 'test@evsu.edu.ph', password: 'Password123!', department_id: 1 };
  assert.equal(validateRegistration({ ...input, role: 'adviser' }), null);
  assert.equal(validateRegistration({ ...input, role: 'department_head' }), null);
  assert(validateRegistration({ ...input, role: 'department_head', program_id: 1 }));
  for (const role of ['admin','administrator','constructor']) assert(validateRegistration({ ...input, role }));
  assert(validateRegistration({ ...input, role: 'student' }));
  assert.equal(validateRegistration({ ...input, program_id: 1 }), null);
  assert(validateRegistration({ ...input, role: 'adviser', program_id: 1 }));
  assert.equal(accountError({ account_status: 'approved' }), null);
});

test('pending and rejected users cannot finish a previously issued sign-in challenge or use currentUser', async () => {
  const oldVerify = codes.verify, oldFind = users.findSafeById;
  try {
    codes.verify = async () => 1;
    for (const [status, code] of [['pending','ACCOUNT_PENDING_APPROVAL'],['rejected','ACCOUNT_REJECTED']]) {
      users.findSafeById = async () => ({ id: 1, role: 'adviser', is_active: 1, email_verified_at: new Date(), account_status: status, rejection_reason: 'Department mismatch' });
      const res = response();
      await controller.verifyLoginCode({ body: { challenge_token: 'a'.repeat(64), code: '123456' } }, res);
      assert.equal(res.statusCode,403); assert.equal(res.body.code,code);
      if (status === 'rejected') assert.match(res.body.message,/Department mismatch/);
      const me = response(); await controller.currentUser({ user: { id: 1 } },me);
      assert.equal(me.body.code,code);
    }
  } finally { codes.verify = oldVerify; users.findSafeById = oldFind; }
});
after(() => db.end());
