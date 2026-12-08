const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../src/db/database");
const userModel = require("../src/models/userModel");
const loginCodeModel = require("../src/models/loginCodeModel");
const emailService = require("../src/services/emailService");
const service = require("../src/services/loginCodeService");
const authController = require("../src/controllers/authController");
const { hashToken } = require("../src/utils/authTokens");
const { validateVerifyLoginCode } = require("../src/utils/authValidation");

const originals = [];
const patch = (target, key, value) => { originals.push([target, key, target[key]]); target[key] = value; };
let sent, created, env;

beforeEach(() => {
  patch(require('../src/services/enrollmentEligibilityService'), 'restriction', async () => null);
  patch(require("../src/services/presenceService"), "openSession", async () => {});
  sent = []; created = []; env = { ...process.env };
  process.env.SEND_REGISTRATION_VERIFICATION = "true";
  process.env.NODE_ENV = "production";
  process.env.JWT_SECRET = "test-secret";
  patch(emailService, "isConfigured", () => true);
  patch(emailService, "send", async mail => { sent.push(mail); });
  patch(loginCodeModel, "countRecent", async () => 0);
  patch(loginCodeModel, "create", async record => { created.push(record); });
});
afterEach(() => {
  while (originals.length) { const [target, key, value] = originals.pop(); target[key] = value; }
  process.env = env;
});
function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test("auto logout switch controls password and code session expiry", async () => {
  const user = { id: 5, email: "ok@evsu.edu.ph", role: "student", is_active: 1, account_status: "approved", email_verified_at: new Date(), password_hash: await bcrypt.hash("password123", 4) };
  patch(userModel, "findByEmail", async () => user);
  patch(userModel, "findSafeById", async () => user);
  patch(service, "verify", async () => user.id);
  for (const autoLogout of [undefined, true, false]) {
    for (const method of ["login", "verifyLoginCode"]) {
      const res = response();
      await authController[method]({ body: { email: user.email, password: "password123", challenge_token: "a".repeat(64), code: "123456", auto_logout: autoLogout } }, res);
      assert.equal(res.statusCode, 200);
      const payload = jwt.verify(res.body.data.token, process.env.JWT_SECRET);
      if (autoLogout === false) {
        assert.equal(payload.exp, undefined);
        assert.equal(payload.auto_logout, false);
      } else assert.equal(payload.exp - payload.iat, 3600);
    }
  }
});

test("persistent sessions retain revocation checks and reject expired ordinary tokens", async () => {
  const presence = require("../src/services/presenceService");
  assert.equal(presence.identity("token", undefined, true).expiresAt, "9999-12-31 00:00:00");
  assert.throws(() => presence.identity("token", undefined), { statusCode: 401 });
  assert.throws(() => presence.identity("token", 1), { statusCode: 401 });
  const authenticateToken = require("../src/middleware/authMiddleware");
  const token = jwt.sign({ id: 5, email: "ok@evsu.edu.ph", role: "student", auto_logout: false }, process.env.JWT_SECRET, { jwtid: "persistent-session" });
  patch(presence, "valid", async () => false);
  const res = response();
  await authenticateToken({ get: () => "Bearer " + token }, res, () => assert.fail("revoked session must not authenticate"));
  assert.equal(res.statusCode, 401);
});
function fakeConnection() {
  const calls = [];
  return { calls, beginTransaction: async () => calls.push("begin"), commit: async () => calls.push("commit"),
    rollback: async () => calls.push("rollback"), release: () => calls.push("release") };
}
const codeFrom = mail => mail.text.match(/\n\n(\d{6})\n\n/)[1];

test("login codes appear in development terminal with SMTP but stay out of production logs", async () => {
  const logs = [];
  patch(console, "log", line => logs.push(line));
  const user = { id: 5, email: "ok@evsu.edu.ph", first_name: "Test" };
  process.env.NODE_ENV = "development";
  await (await service.issue(user)).delivery;
  assert.deepEqual(logs, [`[dev] login code for user 5: ${codeFrom(sent[0])}`]);
  logs.length = 0;
  process.env.NODE_ENV = "production";
  await (await service.issue(user)).delivery;
  assert.equal(logs.length, 0);
});

test("verify-code validation requires a 64-hex challenge and a 6-digit code", () => {
  assert.equal(validateVerifyLoginCode({ challenge_token: "a".repeat(64), code: "012345" }), null);
  assert.match(validateVerifyLoginCode({ challenge_token: "x", code: "012345" }), /no longer valid/);
  for (const code of [undefined, 123456, "12345", "1234567", "12a456"]) {
    assert.match(validateVerifyLoginCode({ challenge_token: "a".repeat(64), code }), /6-digit code/);
  }
});

test("issue emails a 6-digit code and stores only hashes bound to the challenge", async () => {
  const result = await service.issue({ id: 5, email: "s@evsu.edu.ph", first_name: "Ana" });
  await result.delivery;
  const code = codeFrom(sent[0]);
  assert.equal(sent[0].to, "s@evsu.edu.ph");
  assert.match(sent[0].subject, new RegExp(`^${code} is your .* sign-in code$`));
  assert.match(result.challengeToken, /^[a-f0-9]{64}$/);
  assert.equal(result.expiresInMinutes, 10);
  assert.deepEqual(created[0], { userId: 5, purpose: "login", challengeHash: hashToken(result.challengeToken),
    codeHash: hashToken(`${result.challengeToken}:${code}`), ttlMinutes: 10 });

  const reset = await service.issue({ id: 5, email: "s@evsu.edu.ph" }, "password_reset");
  await reset.delivery;
  assert.equal(created[1].purpose, "password_reset");
  assert.match(sent[1].subject, /password reset code$/);
});

test("issue refuses with 429 after too many recent codes", async () => {
  patch(loginCodeModel, "countRecent", async () => 5);
  await assert.rejects(service.issue({ id: 5, email: "s@evsu.edu.ph" }), { statusCode: 429 });
  assert.equal(sent.length, 0);
});

test("verify consumes a correct code and counts wrong guesses", async () => {
  const challenge = "c".repeat(64);
  const record = { id: 9, user_id: 4, code_hash: hashToken(`${challenge}:123456`), attempts: 0 };
  const connection = fakeConnection();
  let consumed, failed;
  patch(db, "getConnection", async () => connection);
  patch(loginCodeModel, "findValidForUpdate", async (hash, purpose) => hash === hashToken(challenge) && purpose === "login" ? record : null);
  patch(loginCodeModel, "consume", async id => { consumed = id; });
  patch(loginCodeModel, "recordFailedAttempt", async args => { failed = args; });

  await assert.rejects(service.verify(challenge, "000000"), { statusCode: 400, message: "Incorrect code. 4 attempts left." });
  assert.deepEqual(failed, { id: 9, maxAttempts: 5 });
  assert.equal(consumed, undefined);
  record.attempts = 4;
  await assert.rejects(service.verify(challenge, "000000"), { message: /Too many incorrect codes/ });
  record.attempts = 0;
  assert.equal(await service.verify(challenge, "123456"), 4);
  assert.equal(consumed, 9);
  await assert.rejects(service.verify("d".repeat(64), "123456"), { statusCode: 400, message: /expired/ });
  assert.equal(connection.calls.filter(c => c === "rollback").length, 1, "only the unknown challenge rolls back");
  assert.equal(connection.calls.filter(c => c === "commit").length, 3, "wrong guesses are committed");
  assert.equal(connection.calls.filter(c => c === "release").length, 4);
});

test("login/code checks the password and account state before emailing a code", async () => {
  const passwordHash = await bcrypt.hash("correct-password", 4);
  const users = {
    "ok@evsu.edu.ph": { id: 1, email: "ok@evsu.edu.ph", password_hash: passwordHash, is_active: 1, email_verified_at: new Date() },
    "new@evsu.edu.ph": { id: 2, email: "new@evsu.edu.ph", password_hash: passwordHash, is_active: 1, email_verified_at: null },
    "off@evsu.edu.ph": { id: 3, email: "off@evsu.edu.ph", password_hash: passwordHash, is_active: 0, email_verified_at: new Date() },
  };
  patch(userModel, "findByEmail", async email => users[email] || null);
  const call = async body => { const res = response(); await authController.requestLoginCode({ body }, res); return res; };

  assert.equal((await call({ email: "bad", password: "x" })).statusCode, 400);
  assert.equal((await call({ email: "ok@evsu.edu.ph", password: "wrong" })).statusCode, 401);
  assert.equal((await call({ email: "off@evsu.edu.ph", password: "correct-password" })).statusCode, 403);
  assert.equal((await call({ email: "new@evsu.edu.ph", password: "correct-password" })).body.code, "EMAIL_NOT_VERIFIED");
  assert.equal(sent.length, 0);

  const res = await call({ email: " OK@evsu.edu.ph ", password: "correct-password" });
  assert.equal(res.statusCode, 200);
  assert.match(res.body.data.challenge_token, /^[a-f0-9]{64}$/);
  assert.equal(res.body.data.expires_in_minutes, 10);
  assert.equal(res.body.data.token, undefined, "no session token before the code is entered");
  assert.equal(sent.length, 1);
});

test("login/verify-code issues the session token for a correct code", async () => {
  patch(service, "verify", async (challenge, code) => {
    if (code !== "123456") throw Object.assign(new Error("Incorrect code. 4 attempts left."), { statusCode: 400 });
    return 1;
  });
  const accounts = { 1: { id: 1, first_name: "Ana", email: "ok@evsu.edu.ph", role: "student", is_active: 1, email_verified_at: new Date() } };
  patch(userModel, "findSafeById", async id => accounts[id] || null);
  const call = async body => { const res = response(); await authController.verifyLoginCode({ body }, res); return res; };

  assert.equal((await call({ challenge_token: "a".repeat(64), code: "12" })).statusCode, 400);
  const wrong = await call({ challenge_token: "a".repeat(64), code: "000000" });
  assert.equal(wrong.statusCode, 400);
  assert.match(wrong.body.message, /Incorrect code/);

  const ok = await call({ challenge_token: "a".repeat(64), code: "123456" });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.data.user.email, "ok@evsu.edu.ph");
  assert.equal(jwt.verify(ok.body.data.token, "test-secret").id, 1);

  accounts[1].is_active = 0;
  assert.equal((await call({ challenge_token: "a".repeat(64), code: "123456" })).statusCode, 403);
});

const passwordReset = require("../src/services/passwordResetService");
const resetModel = require("../src/models/passwordResetModel");
const { validateResetPasswordCode } = require("../src/utils/authValidation");

test("reset-password/code validation checks challenge, code and password strength", () => {
  const ok = { challenge_token: "a".repeat(64), code: "123456", password: "New-password1!" };
  assert.equal(validateResetPasswordCode(ok), null);
  assert.match(validateResetPasswordCode({ ...ok, code: "1" }), /6-digit code/);
  assert.match(validateResetPasswordCode({ ...ok, password: "short" }), /between 8 and 72/);
  assert.match(validateResetPasswordCode({ ...ok, password: undefined }), /required/);
});

test("requestResetCode emails only real active accounts and always returns a challenge", async () => {
  const users = { "ok@evsu.edu.ph": { id: 1, email: "ok@evsu.edu.ph", is_active: 1 },
    "off@evsu.edu.ph": { id: 2, email: "off@evsu.edu.ph", is_active: 0 } };
  patch(userModel, "findByEmail", async email => users[email] || null);
  for (const email of ["none@evsu.edu.ph", "off@evsu.edu.ph"]) {
    const result = await passwordReset.requestResetCode(email);
    assert.match(result.challengeToken, /^[a-f0-9]{64}$/);
    assert.equal(result.delivery, undefined);
  }
  assert.equal(created.length, 0);
  const real = await passwordReset.requestResetCode("ok@evsu.edu.ph");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(created[0].purpose, "password_reset");
  assert.equal(created[0].challengeHash, hashToken(real.challengeToken));
  assert.equal(sent.length, 1);
  assert.equal(real.delivery, undefined, "delivery is not exposed to the controller");

  patch(loginCodeModel, "countRecent", async () => 5);
  const limited = await passwordReset.requestResetCode("ok@evsu.edu.ph");
  assert.match(limited.challengeToken, /^[a-f0-9]{64}$/, "rate limit is silent");
  assert.equal(created.length, 1);
});

test("resetPasswordWithCode sets the new password inside the code's transaction", async () => {
  const challenge = "e".repeat(64);
  const connection = fakeConnection();
  let saved, lookedUpPurpose;
  patch(db, "getConnection", async () => connection);
  patch(loginCodeModel, "findValidForUpdate", async (hash, purpose) => {
    lookedUpPurpose = purpose;
    return hash === hashToken(challenge) ? { id: 3, user_id: 8, code_hash: hashToken(`${challenge}:654321`), attempts: 0 } : null;
  });
  patch(loginCodeModel, "consume", async () => {});
  patch(loginCodeModel, "recordFailedAttempt", async () => {});
  patch(resetModel, "setPassword", async (args, conn) => { saved = args; assert.equal(conn, connection); });

  await assert.rejects(passwordReset.resetPasswordWithCode(challenge, "000000", "New-password1!"), { message: /Incorrect code/ });
  assert.equal(saved, undefined);
  await passwordReset.resetPasswordWithCode(challenge, "654321", "New-password1!");
  assert.equal(lookedUpPurpose, "password_reset");
  assert.equal(saved.userId, 8);
  assert.ok(await bcrypt.compare("New-password1!", saved.passwordHash));
});

test("forgot-password/code and reset-password/code controllers", async () => {
  patch(passwordReset, "requestResetCode", async () => ({ challengeToken: "f".repeat(64), expiresInMinutes: 10 }));
  patch(passwordReset, "resetPasswordWithCode", async (challenge, code) => {
    if (code !== "123456") throw Object.assign(new Error("Incorrect code. 4 attempts left."), { statusCode: 400 });
  });
  const forgot = async body => { const res = response(); await authController.forgotPasswordCode({ body }, res); return res; };
  const reset = async body => { const res = response(); await authController.resetPasswordCode({ body }, res); return res; };

  assert.equal((await forgot({ email: "x@gmail.com" })).statusCode, 400);
  const sentCode = await forgot({ email: "ok@evsu.edu.ph" });
  assert.equal(sentCode.statusCode, 200);
  assert.equal(sentCode.body.data.challenge_token, "f".repeat(64));

  const body = { challenge_token: "f".repeat(64), code: "123456", password: "New-password1!" };
  assert.equal((await reset({ ...body, password: "short" })).statusCode, 400);
  assert.match((await reset({ ...body, code: "000000" })).body.message, /Incorrect code/);
  const done = await reset(body);
  assert.equal(done.statusCode, 200);
  assert.match(done.body.message, /password has been reset/);
});
