const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateEmail } = require('../src/utils/emailValidation');
const { validateLogin, validateRegistration, validateForgotPassword } = require('../src/utils/authValidation');

test('email policy applies to registration, login and recovery in both modes', () => {
  const previous = process.env.REQUIRE_EVSU_EMAIL;
  const input = { first_name: 'Ana', last_name: 'Cruz', password: 'password123', department_id: 1, program_id: 2 };
  try {
    for (const mode of ['true', 'false']) {
      process.env.REQUIRE_EVSU_EMAIL = mode;
      for (const validate of [validateLogin, validateRegistration, validateForgotPassword]) {
        assert.equal(validate({ ...input, email: ' Ana@EVSU.EDU.PH ' }), null);
        assert.equal(validate({ ...input, email: ' Ana@gmail.com ' }), mode === 'false' ? null : 'Use a valid EVSU email address ending in @evsu.edu.ph');
        for (const email of ['invalid', '@gmail.com', 'a@@gmail.com', 'a b@gmail.com', 'a@localhost', 'a@.com', 'a@domain..com', 'a'.repeat(255) + '@gmail.com']) {
          assert.ok(validate({ ...input, email }), email);
        }
      }
    }
    process.env.REQUIRE_EVSU_EMAIL = 'FALSE';
    assert.equal(validateEmail('user@example.org'), null);
    process.env.REQUIRE_EVSU_EMAIL = 'invalid';
    assert.ok(validateEmail('user@example.org'), 'unknown values retain EVSU restriction');
    assert.ok(validateEmail(null));
  } finally {
    if (previous === undefined) delete process.env.REQUIRE_EVSU_EMAIL;
    else process.env.REQUIRE_EVSU_EMAIL = previous;
  }
});
