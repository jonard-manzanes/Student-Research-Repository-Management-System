const crypto = require("crypto");
const db = require("../db/database");
const loginCodeModel = require("../models/loginCodeModel");
const emailService = require("./emailService");
const { newToken, hashToken, escapeHtml } = require("../utils/authTokens");

const CODE_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const MAX_REQUESTS_PER_WINDOW = 5;
const REQUEST_WINDOW_MINUTES = 15;

// Emailed one-time codes: mobile sign-in (`login`) and in-app password reset (`password_reset`).
const PURPOSES = {
  login: {
    subject: code => `${code} is your EVSU Research Repository sign-in code`,
    intro: "Use this code to finish signing in to the EVSU Research Repository app:",
    outro: "If you did not try to sign in, change your password.",
  },
  password_reset: {
    subject: code => `${code} is your EVSU Research Repository password reset code`,
    intro: "Use this code in the EVSU Research Repository app to choose a new password:",
    outro: "If you did not request this, you can ignore this email. Your password will not change.",
  },
};

const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });

function newCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, "0");
}

// Binding the code to its challenge means a stored hash cannot be matched by trying all 10^6 codes.
function hashCode(challengeToken, code) {
  return hashToken(`${challengeToken}:${code}`);
}

async function deliver(user, code, purpose) {
  const { subject, intro, outro } = PURPOSES[purpose];
  const name = user.first_name || "there";
  const expiry = `The code expires in ${CODE_TTL_MINUTES} minutes.`;
  if (purpose === "login" && process.env.NODE_ENV !== "production" && emailService.isConfigured()) {
    console.log(`[dev] login code for user ${user.id}: ${code}`);
  }
  await emailService.sendOrLog({
    to: user.email,
    subject: subject(code),
    text: `Hi ${name},\n\n${intro}\n\n${code}\n\n${expiry} ${outro}`,
    html: `<p>Hi ${escapeHtml(name)},</p><p>${intro}</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${code}</p><p>${expiry} ${outro}</p>`,
  }, `${purpose} code for user ${user.id}: ${code}`);
}

/** A challenge that matches no stored code, for callers that must not reveal whether an account exists. */
function decoy() {
  return { challengeToken: newToken(), expiresInMinutes: CODE_TTL_MINUTES };
}

/**
 * Stores a new code and emails it. Returns the challenge to verify against, plus the
 * delivery promise so callers decide whether to wait for the email.
 */
async function issue(user, purpose = "login") {
  if (await loginCodeModel.countRecent(user.id, purpose, REQUEST_WINDOW_MINUTES) >= MAX_REQUESTS_PER_WINDOW) {
    throw fail("Too many codes requested. Wait a few minutes and try again.", 429);
  }
  const challengeToken = newToken();
  const code = newCode();
  await loginCodeModel.create({
    userId: user.id,
    purpose,
    challengeHash: hashToken(challengeToken),
    codeHash: hashCode(challengeToken, code),
    ttlMinutes: CODE_TTL_MINUTES,
  });
  return { challengeToken, expiresInMinutes: CODE_TTL_MINUTES, delivery: deliver(user, code, purpose) };
}

/**
 * Consumes a correct code and returns its user id; wrong guesses count toward MAX_ATTEMPTS.
 * onVerified(userId, connection) runs in the same transaction, so its writes and the
 * code's consumption succeed or fail together.
 */
async function verify(challengeToken, code, { purpose = "login", onVerified } = {}) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const record = await loginCodeModel.findValidForUpdate(hashToken(challengeToken), purpose, connection);
    if (!record) {
      await connection.rollback();
      throw fail("This code has expired or is no longer valid. Request a new one.", 400);
    }
    const matches = crypto.timingSafeEqual(Buffer.from(hashCode(challengeToken, code)), Buffer.from(record.code_hash));
    if (!matches) {
      await loginCodeModel.recordFailedAttempt({ id: record.id, maxAttempts: MAX_ATTEMPTS }, connection);
      await connection.commit();
      const remaining = MAX_ATTEMPTS - Number(record.attempts) - 1;
      throw fail(remaining > 0
        ? `Incorrect code. ${remaining} ${remaining === 1 ? "attempt" : "attempts"} left.`
        : "Too many incorrect codes. Request a new one.", 400);
    }
    await loginCodeModel.consume(record.id, connection);
    if (onVerified) await onVerified(record.user_id, connection);
    await connection.commit();
    return record.user_id;
  } catch (error) {
    if (!error.statusCode) await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { issue, verify, decoy, CODE_TTL_MINUTES, MAX_ATTEMPTS };
