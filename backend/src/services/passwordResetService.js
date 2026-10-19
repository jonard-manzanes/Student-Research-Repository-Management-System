const bcrypt = require("bcryptjs");
const db = require("../db/database");
const userModel = require("../models/userModel");
const resetModel = require("../models/passwordResetModel");
const emailService = require("./emailService");
const { newToken, hashToken, appLink, escapeHtml } = require("../utils/authTokens");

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
    html: `<p>Hi ${escapeHtml(name)},</p><p>We received a request to reset your password. Open this link within ${TOKEN_TTL_MINUTES} minutes to choose a new one:</p><p><a href="${escapeHtml(link)}">Reset my password</a></p><p>If you did not request this, you can ignore this email. Your password will not change.</p>`,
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

module.exports = { requestReset, resetPassword, hashToken, TOKEN_TTL_MINUTES };
