const db = require("../db/database");
const userModel = require("../models/userModel");
const verificationModel = require("../models/emailVerificationModel");
const emailService = require("./emailService");
const authConfig = require("../config/auth");
const { newToken, hashToken, appLink } = require("../utils/authTokens");
const { renderEmail } = require("./emailTemplate");

const TOKEN_TTL_MINUTES = 24 * 60;
const MAX_REQUESTS_PER_WINDOW = 3;
const REQUEST_WINDOW_MINUTES = 15;

async function deliver(user, link) {
  const name = user.first_name || "there";
  await emailService.sendOrLog({
    to: user.email,
    subject: "Verify your EVSU Research Repository account",
    text: `Hi ${name},\n\nWelcome to the EVSU Research Repository. Confirm your email address within 24 hours to activate your account:\n\n${link}\n\nIf you did not create this account, you can ignore this email.`,
    html: renderEmail({
      name,
      intro: "Welcome to the EVSU Research Repository. Confirm your email address to activate your account.",
      actionLabel: "Verify my email",
      actionUrl: link,
      expiry: "This link expires in 24 hours.",
      outro: "If you did not create this account, you can ignore this email.",
    }),
  }, `Email verification link for user ${user.id}: ${link}`);
}

/** Creates a fresh link and emails it after the caller responds; failures are only logged. */
async function issue(user) {
  if (!authConfig.sendRegistrationVerification) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [result] = await connection.execute("UPDATE users SET email_verified_at=UTC_TIMESTAMP() WHERE id=? AND email_verified_at IS NULL", [user.id]);
      if (result.affectedRows) await require("./adviserAccountService").notifyHeads(user.id, connection);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally { connection.release(); }
    return;
  }
  const token = newToken();
  const link = appLink("/verify-email", token);
  await verificationModel.create({ userId: user.id, tokenHash: hashToken(token), ttlMinutes: TOKEN_TTL_MINUTES });
  deliver(user, link).catch(error => console.error("Verification email failed:", error.code || error.message));
}

// Always resolves without revealing whether the email belongs to an unverified account.
async function resend(email) {
  if (!authConfig.sendRegistrationVerification) return;
  const user = await userModel.findByEmail(email);
  if (!user || user.email_verified_at || !Boolean(Number(user.is_active))) return;
  if (await verificationModel.countRecent(user.id, REQUEST_WINDOW_MINUTES) >= MAX_REQUESTS_PER_WINDOW) return;
  await issue(user);
}

async function verify(token) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const record = await verificationModel.findValidForUpdate(hashToken(token), connection);
    if (!record) {
      await connection.rollback();
      throw Object.assign(new Error("This verification link is invalid or has expired. Request a new one."), { statusCode: 400 });
    }
    await verificationModel.consumeAndVerify({ tokenId: record.id, userId: record.user_id }, connection);
    const pendingAdviser = await require("./adviserAccountService").notifyHeads(record.user_id, connection);
    await connection.commit();
    return { pendingAdviser };
  } catch (error) {
    if (!error.statusCode) await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { issue, resend, verify, TOKEN_TTL_MINUTES };
