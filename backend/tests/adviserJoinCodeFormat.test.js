const { test } = require('node:test');
const assert = require('node:assert/strict');
const { joinCode } = require('../src/validators/adviserAssignmentValidation');

test('six-character join codes normalize case and whitespace', () => {
  assert.equal(joinCode(' a1b2c3 '), 'A1B2C3');
  assert.equal(joinCode('012345'), '012345');
});

test('existing adviser codes remain usable', () => {
  assert.equal(joinCode('adv-0123456789abcdef'), 'ADV-0123456789ABCDEF');
});

test('incomplete, oversized and non-alphanumeric codes are rejected', () => {
  for (const code of ['ABC12', 'ABC1234', 'ABC!23', '', null]) {
    assert.throws(() => joinCode(code), /valid adviser join code/);
  }
});
