const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const db = require("../src/db/database");
const userModel = require("../src/models/userModel");
const resetModel = require("../src/models/passwordResetModel");
const emailService = require("../src/services/emailService");
const service = require("../src/services/passwordResetService");
const { validateForgotPassword, validateResetPassword } = require("../src/utils/authValidation");

const originals = {};
const patch = (target, key, value) => { originals[`${key}`] = [target, key, target[key]]; target[key] = value; };
let sent, created, env;

beforeEach(() => {
  sent = []; created = []; env = { ...process.env };
  process.env.PUBLIC_APP_ORIGIN = "https://repo.example.edu";
  process.env.NODE_ENV = "production";
  patch(emailService, "isConfigured", () => true);
  patch(emailService, "send", async mail => { sent.push(mail); });
  patch(resetModel, "countRecent", async () => 0);
  patch(resetModel, "create", async record => { created.push(record); });
});
afterEach(() => {
  for (const [target, key, value] of Object.values(originals)) target[key] = value;
  process.env = env;
});
const flush = () => new Promise(resolve => setImmediate(resolve));

test("validation accepts EVSU emails and 64-hex tokens with 8–72 byte passwords", () => {
  assert.equal(validateForgotPassword({ email: " Student@EVSU.edu.ph " }), null);
  assert.match(validateForgotPassword({ email: "student@gmail.com" }), /EVSU/);
  assert.equal(validateForgotPassword({}), "email is required");
  const token = "a".repeat(64);
  assert.equal(validateResetPassword({ token, password: "Password123!" }), null);
  for (const bad of [undefined, "abc", "A".repeat(64), "a".repeat(65)]) assert.match(validateResetPassword({ token: bad, password: "Password123!" }), /invalid or has expired/);
  assert.match(validateResetPassword({ token, password: "short" }), /8 and 72/);
  assert.match(validateResetPassword({ token, password: "é".repeat(37) }), /8 and 72/);
  assert.match(validateResetPassword({ token, password: "password123" }), /uppercase/);
});

test("request emails a single-use link and stores only the token hash", async () => {
  patch(userModel, "findByEmail", async () => ({ id: 7, email: "student@evsu.edu.ph", first_name: "<Ana>", is_active: 1 }));
  await service.requestReset("student@evsu.edu.ph");
  await flush();
  assert.equal(created.length, 1);
  assert.equal(sent.length, 1);
  const token = sent[0].text.match(/token=([a-f0-9]{64})/)[1];
  assert.equal(created[0].tokenHash, service.hashToken(token));
  assert.notEqual(created[0].tokenHash, token);
  assert.equal(created[0].ttlMinutes, service.TOKEN_TTL_MINUTES);
  assert.equal(sent[0].to, "student@evsu.edu.ph");
  assert.ok(sent[0].text.includes("https://repo.example.edu/reset-password?token="));
  assert.ok(sent[0].html.includes("&lt;Ana&gt;"));
});

test("unknown, inactive and rate-limited accounts silently receive nothing", async () => {
  patch(userModel, "findByEmail", async () => null);
  await service.requestReset("nobody@evsu.edu.ph");
  patch(userModel, "findByEmail", async () => ({ id: 1, email: "x@evsu.edu.ph", is_active: 0 }));
  await service.requestReset("x@evsu.edu.ph");
  patch(userModel, "findByEmail", async () => ({ id: 1, email: "x@evsu.edu.ph", is_active: 1 }));
  patch(resetModel, "countRecent", async () => 3);
  await service.requestReset("x@evsu.edu.ph");
  await flush();
  assert.equal(created.length, 0);
  assert.equal(sent.length, 0);
});

test("email failures are logged without failing the request", async () => {
  patch(userModel, "findByEmail", async () => ({ id: 7, email: "s@evsu.edu.ph", is_active: 1 }));
  patch(emailService, "send", async () => { throw new Error("SMTP down"); });
  const logged = [];
  patch(console, "error", (...args) => logged.push(args.join(" ")));
  await service.requestReset("s@evsu.edu.ph");
  await flush();
  assert.equal(created.length, 1);
  assert.ok(logged.some(line => line.includes("SMTP down")));
});

function fakeConnection(record) {
  const calls = [];
  return { calls, beginTransaction: async () => calls.push("begin"), commit: async () => calls.push("commit"),
    rollback: async () => calls.push("rollback"), release: () => calls.push("release"), record };
}

test("reset hashes the new password and consumes the token in one transaction", async () => {
  const connection = fakeConnection();
  let consumed;
  patch(db, "getConnection", async () => connection);
  patch(resetModel, "findValidForUpdate", async hash => hash === service.hashToken("b".repeat(64)) ? { id: 3, user_id: 7 } : null);
  patch(resetModel, "consumeAndSetPassword", async args => { consumed = args; });
  await service.resetPassword("b".repeat(64), "newPassword1");
  assert.deepEqual(connection.calls, ["begin", "commit", "release"]);
  assert.equal(consumed.tokenId, 3);
  assert.equal(consumed.userId, 7);
  assert.ok(await bcrypt.compare("newPassword1", consumed.passwordHash));
});

test("reset rejects invalid, used or expired tokens with 400 and rolls back", async () => {
  const connection = fakeConnection();
  patch(db, "getConnection", async () => connection);
  patch(resetModel, "findValidForUpdate", async () => null);
  patch(resetModel, "consumeAndSetPassword", async () => assert.fail("must not change password"));
  await assert.rejects(service.resetPassword("c".repeat(64), "newPassword1"), error => error.statusCode === 400);
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

test("reset rolls back on database errors", async () => {
  const connection = fakeConnection();
  patch(db, "getConnection", async () => connection);
  patch(resetModel, "findValidForUpdate", async () => ({ id: 1, user_id: 1 }));
  patch(resetModel, "consumeAndSetPassword", async () => { throw Object.assign(new Error("boom"), { code: "ER_LOCK" }); });
  await assert.rejects(service.resetPassword("d".repeat(64), "newPassword1"), /boom/);
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

test.after(() => db.end());
