const db = require("../db/database");
const userModel = require("../models/userModel");
const verificationModel = require("../models/emailVerificationModel");
const emailService = require("./emailService");
const { newToken, hashToken, appLink } = require("../utils/authTokens");
const { renderEmail } = require("./emailTemplate");

const TOKEN_TTL_MINUTES = 24 * 60;
const MAX_REQUESTS_PER_WINDOW = 3;
const REQUEST_WINDOW_MINUTES = 15;

function messageFor(user, source) {
  const createdByAdmin = source === "admin";
  switch (user.role) {
    case "department_head":
      return {
        subject: "Verify your Department Head account",
        intro: createdByAdmin
          ? "Welcome to the EVSU Research Repository. A repository administrator created a Department Head account for you. Verify your email to sign in and access your department workspace, including adviser requests and research reviews."
          : "Welcome to the EVSU Research Repository. Verify your email to sign in and access your Department Head workspace, including adviser requests and research reviews.",
      };
    case "adviser":
      return {
        subject: "Verify your adviser account",
        intro: createdByAdmin
          ? "Welcome to the EVSU Research Repository. A repository administrator created an adviser account for you. Verify your email to continue; your Department Head must approve the adviser request before you can sign in."
          : "Thanks for registering as an adviser with the EVSU Research Repository. Verify your email to continue; your Department Head must approve your adviser request before you can sign in.",
      };
    case "student":
      return {
        subject: "Verify your student account",
        intro: createdByAdmin
          ? "Welcome to the EVSU Research Repository. A repository administrator created a student account for you. Verify your email to sign in and access student research services."
          : "Thanks for registering with the EVSU Research Repository. Verify your email to activate your student account and access research services.",
      };
    default:
      return {
        subject: "Verify your EVSU Research Repository account",
        intro: createdByAdmin
          ? "Welcome to the EVSU Research Repository. A repository administrator created an account for you. Verify your email before signing in."
          : "Welcome to the EVSU Research Repository. Verify your email before signing in.",
      };
  }
}

async function deliver(user, link, source) {
  const name = user.first_name || "there";
  const message = messageFor(user, source);
  const expiry = "This link expires in 24 hours.";
  const outro = "If you did not expect this account, contact your repository administrator. You can ignore this email if you did not request it.";
  await emailService.sendOrLog({
    to: user.email,
    subject: message.subject,
    text: `Hi ${name},\n\n${message.intro}\n\nVerify your email within 24 hours using this link:\n\n${link}\n\n${expiry}\n${outro}`,
    html: renderEmail({
      name,
      intro: message.intro,
      actionLabel: "Verify my email",
      actionUrl: link,
      expiry,
      outro,
    }),
  }, `Email verification link for user ${user.id}: ${link}`);
}

/** Creates a fresh link and emails it after the caller responds; failures are only logged. */
async function issue(user, { source = "self" } = {}) {
  const token = newToken();
  const link = appLink("/verify-email", token);
  await verificationModel.create({ userId: user.id, tokenHash: hashToken(token), ttlMinutes: TOKEN_TTL_MINUTES });
  deliver(user, link, source).catch(error => console.error("Verification email failed:", error.code || error.message));
}

// Always resolves without revealing whether the email belongs to an unverified account.
async function resend(email) {
  const user = await userModel.findByEmail(email);
  if (!user || user.email_verified_at) return;
  if (await verificationModel.countRecent(user.id, REQUEST_WINDOW_MINUTES) >= MAX_REQUESTS_PER_WINDOW) return;
  await issue(user, { source: "resend" });
}

async function verify(token) {
  const connection = await db.getConnection();
  let userId, pendingAdviser;
  try {
    await connection.beginTransaction();
    const record = await verificationModel.findValidForUpdate(hashToken(token), connection);
    if (!record) {
      await connection.rollback();
      throw Object.assign(new Error("This verification link is invalid or has expired. Request a new one."), { statusCode: 400 });
    }
    await verificationModel.consumeAndVerify({ tokenId: record.id, userId: record.user_id }, connection);
    pendingAdviser = await require("./adviserAccountService").notifyHeads(record.user_id, connection);
    await connection.commit();
    userId = record.user_id;
  } catch (error) {
    if (!error.statusCode) await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
  const user = await userModel.findSafeById(userId);
  const enrollment = user?.role === 'student' ? await require('./enrollmentEligibilityService').eligibility(user) : null;
  if (enrollment) await require('./enrollmentNotificationService').reconcile(user.department_id,{deliver:false}).catch(error => console.error('Enrollment reconciliation failed:',error.code || error.message));
  return { pendingAdviser, pendingEnrollment: enrollment && enrollment.status !== 'verified' };
}

module.exports = { issue, resend, verify, TOKEN_TTL_MINUTES };
