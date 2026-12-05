const { test } = require("node:test");
const assert = require("node:assert/strict");
const { validateLogin, validateRegistration } = require("../src/utils/authValidation");

const input = { first_name: "Jonard", last_name: "Manzanes", password: "Password123!", department_id: 1, program_id: 2 };

for (const validate of [validateLogin, validateRegistration]) {
  test(`${validate.name} accepts EVSU addresses with case and surrounding whitespace`, () => {
    for (const email of ["jonard.manzanes@evsu.edu.ph", " Jonard.Manzanes@EVSU.EDU.PH "]) {
      assert.equal(validate({ ...input, email }), null);
    }
  });

  test(`${validate.name} rejects other domains and malformed addresses`, () => {
    for (const email of ["jonard@gmail.com", "jonard@sub.evsu.edu.ph", "jonard@evsu.edu.ph.example.com", "jonard@fakeevsu.edu.ph", "@evsu.edu.ph", "jon ard@evsu.edu.ph", "jonard@@evsu.edu.ph", "jonard@evsu.edu.ph\nextra", `${"a".repeat(243)}@evsu.edu.ph`]) {
      assert.equal(validate({ ...input, email }), "Use a valid EVSU email address ending in @evsu.edu.ph");
    }
  });
}

test("registration requires positive integer academic IDs", () => {
  for (const value of [undefined, null, 0, -1, "1", 1.5]) {
    assert.equal(validateRegistration({ ...input, email: "student@evsu.edu.ph", program_id: value }), "Select a valid department and program.");
    assert.equal(validateRegistration({ ...input, email: "student@evsu.edu.ph", department_id: value }), "Select a valid department and program.");
  }
});

test("registration accepts an optional middle initial and rejects oversized values", () => {
  assert.equal(validateRegistration({ ...input, email: "student@evsu.edu.ph", middle_initial: "M" }), null);
  assert.equal(validateRegistration({ ...input, email: "student@evsu.edu.ph", middle_initial: "M".repeat(11) }), "Middle initial must be 10 characters or fewer");
});
