const bcrypt = require("bcryptjs");
const db = require("../db/database");
const userModel = require("../models/userModel");
const resetModel = require("../models/passwordResetModel");
const emailService = require("./emailService");
const loginCode = require("./loginCodeService");
const { newToken, hashToken, appLink } = require("../utils/authTokens");
const { renderEmail } = require("./emailTemplate");

const TOKEN_TTL_MINUTES = 30;
const MAX_REQUESTS_PER_WINDOW = 3;
const REQUEST_WINDOW_MINUTES = 15;
const SALT_ROUNDS = 12;

async function deliver(user, link) {
  const name = user.first_name || "there";
  await emailService.sendOrLog({
    to: user.email,
    subject: "Reset your EVSU Research Repository password",
    text: `Hi ${name},\n\nWe received a request to reset your password. Open this link within ${TOKEN_TTL_MINUTES} minutes to choose a new one:\n\n${link}\n\nIf you did not request this, you can ignore this email. Your password will not change.`,
    html: renderEmail({
      name,
      intro: "We received a request to reset your password.",
      actionLabel: "Reset my password",
      actionUrl: link,
      expiry: `This link expires in ${TOKEN_TTL_MINUTES} minutes.`,
      outro: "If you did not request this, you can ignore this email. Your password will not change.",
    }),
  }, `Password reset link for user ${user.id}: ${link}`);
}

// Always resolves without revealing whether the email belongs to an account.
async function requestReset(email) {
  const user = await userModel.findByEmail(email);
  if (!user || !Boolean(Number(user.is_active))) return;
  if (await resetModel.countRecent(user.id, REQUEST_WINDOW_MINUTES) >= MAX_REQUESTS_PER_WINDOW) return;

  const token = newToken();
  const link = appLink("/reset-password", token);
  await resetModel.create({ userId: user.id, tokenHash: hashToken(token), ttlMinutes: TOKEN_TTL_MINUTES });
  // Not awaited so response timing does not depend on whether an email was sent.
  deliver(user, link).catch(error => console.error("Password reset email failed:", error.code || error.message));
}

async function resetPassword(token, password) {
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const record = await resetModel.findValidForUpdate(hashToken(token), connection);
    if (!record) {
      await connection.rollback();
      throw Object.assign(new Error("This reset link is invalid or has expired. Request a new one."), { statusCode: 400 });
    }
    // Following an emailed link proves ownership of the address, so it also verifies it.
    await resetModel.consumeAndSetPassword({ tokenId: record.id, userId: record.user_id, passwordHash }, connection);
    await connection.commit();
  } catch (error) {
    if (!error.statusCode) await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Mobile reset, step 1: emails a 6-digit code. Unknown, inactive and rate-limited accounts get a
 * decoy challenge and no email, and the email is sent in the background, so neither the response
 * nor its timing reveals whether an account exists.
 */
async function requestResetCode(email) {
  const user = await userModel.findByEmail(email);
  if (!user || !Boolean(Number(user.is_active))) return loginCode.decoy();
  try {
    const { challengeToken, expiresInMinutes, delivery } = await loginCode.issue(user, "password_reset");
    delivery.catch(error => console.error("Password reset code email failed:", error.code || error.message));
    return { challengeToken, expiresInMinutes };
  } catch (error) {
    if (error.statusCode === 429) return loginCode.decoy();
    throw error;
  }
}

/** Mobile reset, step 2: a correct code sets the new password in the same transaction. */
async function resetPasswordWithCode(challengeToken, code, password) {
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  await loginCode.verify(challengeToken, code, {
    purpose: "password_reset",
    onVerified: (userId, connection) => resetModel.setPassword({ userId, passwordHash }, connection),
  });
}

module.exports = { requestReset, resetPassword, requestResetCode, resetPasswordWithCode, hashToken, TOKEN_TTL_MINUTES };
