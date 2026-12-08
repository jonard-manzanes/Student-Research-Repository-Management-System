const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const db = require("../src/db/database");
const userModel = require("../src/models/userModel");
const verificationModel = require("../src/models/emailVerificationModel");
const emailService = require("../src/services/emailService");
const service = require("../src/services/emailVerificationService");
const authController = require("../src/controllers/authController");
const { hashToken } = require("../src/utils/authTokens");
const { validateVerifyEmail } = require("../src/utils/authValidation");

const originals = [];
const patch = (target, key, value) => { originals.push([target, key, target[key]]); target[key] = value; };
let sent, created, env;

beforeEach(() => {
  patch(require('../src/services/enrollmentEligibilityService'), 'restriction', async () => null);
  patch(userModel, 'findSafeById', async () => null);
  patch(require("../src/services/presenceService"), "openSession", async () => {});
  sent = []; created = []; env = { ...process.env };
  process.env.SEND_REGISTRATION_VERIFICATION = "true";
  process.env.PUBLIC_APP_ORIGIN = "https://repo.example.edu";
  process.env.NODE_ENV = "production";
  process.env.JWT_SECRET = "test-secret";
  patch(emailService, "isConfigured", () => true);
  patch(emailService, "send", async mail => { sent.push(mail); });
  patch(verificationModel, "countRecent", async () => 0);
  patch(verificationModel, "create", async record => { created.push(record); });
});
afterEach(() => {
  while (originals.length) { const [target, key, value] = originals.pop(); target[key] = value; }
  process.env = env;
});
const flush = () => new Promise(resolve => setImmediate(resolve));
function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test("verify-email validation accepts only 64 lowercase hex tokens", () => {
  assert.equal(validateVerifyEmail({ token: "a".repeat(64) }), null);
  for (const token of [undefined, "", "A".repeat(64), "a".repeat(63)]) assert.match(validateVerifyEmail({ token }), /invalid or has expired/);
});

test("issue emails a 24-hour verify-email link and stores only the hash", async () => {
  await service.issue({ id: 5, email: "new@evsu.edu.ph", first_name: "Ana" });
  await flush();
  const token = sent[0].text.match(/verify-email\?token=([a-f0-9]{64})/)[1];
  assert.equal(created[0].tokenHash, hashToken(token));
  assert.equal(created[0].ttlMinutes, 24 * 60);
  assert.equal(sent[0].to, "new@evsu.edu.ph");
  assert.ok(sent[0].text.startsWith("Hi Ana,"));
});

test("admin-created accounts get role-specific verification email instructions", async () => {
  for (const [role, subject, text] of [
    ["department_head", "Verify your Department Head account", "department workspace"],
    ["adviser", "Verify your adviser account", "Department Head must approve"],
    ["student", "Verify your student account", "student research services"],
  ]) {
    await service.issue({ id: 10, email: `${role}@evsu.edu.ph`, first_name: "Ana", role }, { source: "admin" });
    await flush();
    const mail = sent.at(-1);
    assert.equal(mail.subject, subject);
    assert.match(mail.text, /repository administrator created/);
    assert.match(mail.text, new RegExp(text));
    assert.match(mail.html, /Verify my email/);
  }
});

test("resend sends to unverified accounts regardless of activation and observes the rate limit", async () => {
  const users = { "v@evsu.edu.ph": { id: 1, email: "v@evsu.edu.ph", is_active: 1, email_verified_at: new Date() },
    "off@evsu.edu.ph": { id: 2, email: "off@evsu.edu.ph", is_active: 0, email_verified_at: null },
    "u@evsu.edu.ph": { id: 3, email: "u@evsu.edu.ph", is_active: 1, email_verified_at: null } };
  patch(userModel, "findByEmail", async email => users[email] || null);
  for (const email of ["v@evsu.edu.ph", "none@evsu.edu.ph"]) await service.resend(email);
  await flush();
  assert.equal(sent.length, 0);
  await service.resend("u@evsu.edu.ph");
  await service.resend("off@evsu.edu.ph");
  await flush();
  assert.equal(sent.length, 2);
  patch(verificationModel, "countRecent", async () => 3);
  await service.resend("u@evsu.edu.ph");
  await flush();
  assert.equal(sent.length, 2);
});

function fakeConnection() {
  const calls = [];
  return { calls, beginTransaction: async () => calls.push("begin"), commit: async () => calls.push("commit"),
    rollback: async () => calls.push("rollback"), release: () => calls.push("release") };
}

test("verify consumes a valid token in a transaction and rejects unknown ones", async () => {
  patch(require("../src/services/adviserAccountService"), "notifyHeads", async () => false);
  const connection = fakeConnection();
  let verified;
  patch(db, "getConnection", async () => connection);
  patch(verificationModel, "findValidForUpdate", async hash => hash === hashToken("b".repeat(64)) ? { id: 9, user_id: 4 } : null);
  patch(verificationModel, "consumeAndVerify", async args => { verified = args; });
  await service.verify("b".repeat(64));
  assert.deepEqual(verified, { tokenId: 9, userId: 4 });
  assert.deepEqual(connection.calls, ["begin", "commit", "release"]);
  connection.calls.length = 0;
  await assert.rejects(service.verify("c".repeat(64)), error => error.statusCode === 400);
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

test("login refuses unverified accounts with EMAIL_NOT_VERIFIED and allows verified ones", async () => {
  const bcrypt = require("bcryptjs");
  const passwordHash = await bcrypt.hash("password123", 4);
  const base = { id: 3, first_name: "A", last_name: "B", email: "u@evsu.edu.ph", role: "student", is_active: 1, password_hash: passwordHash };
  patch(userModel, "findByEmail", async () => ({ ...base, email_verified_at: null }));
  let res = response();
  await authController.login({ body: { email: "u@evsu.edu.ph", password: "password123" } }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "EMAIL_NOT_VERIFIED");
  patch(userModel, "findByEmail", async () => ({ ...base, email_verified_at: new Date() }));
  res = response();
  await authController.login({ body: { email: "u@evsu.edu.ph", password: "password123" } }, res);
  assert.equal(res.statusCode, 200);
  assert.ok(res.body.data.token);
  patch(userModel, "findByEmail", async () => ({ ...base, email_verified_at: null }));
  res = response();
  await authController.login({ body: { email: "u@evsu.edu.ph", password: "wrong-password" } }, res);
  assert.equal(res.statusCode, 401, "unverified status is not revealed without the right password");
});

test("resend-verification responds identically for unknown and unverified emails", async () => {
  patch(userModel, "findByEmail", async () => null);
  const res = response();
  await authController.resendVerification({ body: { email: "nobody@evsu.edu.ph" } }, res);
  assert.equal(res.statusCode, 200);
  assert.match(res.body.message, /If that account still needs verification/);
  const bad = response();
  await authController.resendVerification({ body: { email: "x@gmail.com" } }, bad);
  assert.equal(bad.statusCode, 400);
});

test("legacy setting cannot disable verification or mark an account verified", async () => {
  process.env.SEND_REGISTRATION_VERIFICATION = "false";
  patch(userModel, "findByEmail", async () => ({ id: 6, email: "u@evsu.edu.ph", first_name: "A", is_active: 1, email_verified_at: null }));
  await service.issue({ id: 6, email: "u@evsu.edu.ph", first_name: "A" });
  await service.resend("u@evsu.edu.ph");
  await flush();
  assert.equal(created.length, 2);
  assert.equal(sent.length, 2);
  assert.equal(require("../src/config/auth").sendRegistrationVerification, true);
});

test("verification remains mandatory when the legacy setting is disabled", async () => {
  process.env.SEND_REGISTRATION_VERIFICATION = "false";
  const passwordHash = await require("bcryptjs").hash("password123", 4);
  let user = { id: 5, email: "u@evsu.edu.ph", role: "student", is_active: 1, password_hash: passwordHash, email_verified_at: null, account_status: "approved" };
  patch(userModel, "findByEmail", async () => user);
  patch(service, "issue", async () => {});
  for (const [status, expected] of [["approved", 403], ["pending", 403], ["rejected", 403]]) {
    user = { ...user, account_status: status, role: status === "approved" ? "student" : "adviser" };
    const res = response();
    await authController.login({ body: { email: user.email, password: "password123" } }, res);
    assert.equal(res.statusCode, expected);
    assert.equal(res.body.code, "EMAIL_NOT_VERIFIED");
  }
  const wrong = response();
  await authController.login({ body: { email: user.email, password: "wrong" } }, wrong);
  assert.equal(wrong.statusCode, 401);
  user.is_active = 0;
  const inactive = response();
  await authController.login({ body: { email: user.email, password: "password123" } }, inactive);
  assert.equal(inactive.statusCode, 403);
});

test.after(() => db.end());
