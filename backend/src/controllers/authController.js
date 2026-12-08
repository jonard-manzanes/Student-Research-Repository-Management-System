const { randomUUID } = require("node:crypto");
const presence = require("../services/presenceService");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const userModel = require("../models/userModel");
const {
  validateRegistration,
  validateLogin,
  validateForgotPassword,
  validateResetPassword,
  validateVerifyEmail,
  validateVerifyLoginCode,
  validateResetPasswordCode,
  validateChangePassword,
} = require("../utils/authValidation");
const passwordReset = require("../services/passwordResetService");
const emailVerification = require("../services/emailVerificationService");
const loginCode = require("../services/loginCodeService");

const academicProfile = require("../services/academicProfileService");
const { accountError } = require("../utils/accountStatus");
const SALT_ROUNDS = 12;
const TOKEN_LIFETIME = "1h";

function getJwtSecret() {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured");
  }

  return process.env.JWT_SECRET;
}

function toSafeUser(user) {
  return {
    id: user.id,
    first_name: user.first_name,
    middle_initial: user.middle_initial ?? null,
    student_number: user.student_number ?? null,
    last_name: user.last_name,
    email: user.email,
    role: user.role,
    account_status: user.account_status,
    is_active: Boolean(Number(user.is_active)),
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

async function issueToken(user, autoLogout = true) {
  const blocked = await require('../services/enrollmentEligibilityService').restriction(user);
  if (blocked) throw Object.assign(new Error(blocked.message), { statusCode:403, code:blocked.code });
  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role, ...(autoLogout ? {} : { auto_logout: false }) },
    getJwtSecret(),
    { subject: String(user.id), ...(autoLogout ? { expiresIn: TOKEN_LIFETIME } : {}), jwtid: randomUUID() },
  );
  await presence.openSession(user.id, token, jwt.decode(token).exp, !autoLogout);
  return token;
}

function respondWithServerError(res, error, context) {
  console.error(`${context}:`, error.code || error.message);
  return res.status(500).json({
    success: false,
    message: "An internal server error occurred",
  });
}

async function register(req, res) {
  const input = req.body && typeof req.body === "object" ? req.body : {};
  const validationError = validateRegistration(input);
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  const email = input.email.trim().toLowerCase();

  try {
    if (["adviser", "department_head"].includes(input.role)) {
      const [rows] = await require("../db/database").execute("SELECT id FROM departments WHERE id=?", [input.department_id]);
      if (!rows.length) return res.status(400).json({ success: false, message: "Select a valid department." });
    } else await academicProfile.validateSelection(input);
    const existingUser = await userModel.findByEmail(email);
    if (existingUser) {
      return res
        .status(409)
        .json({ success: false, message: "Email is already registered" });
    }

    const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
    const id = await userModel.create({
      firstName: input.first_name.trim(),
      middleInitial: input.middle_initial,
      lastName: input.last_name.trim(),
      email,
      passwordHash,
      role: ["adviser", "department_head"].includes(input.role) ? input.role : "student",
      departmentId: input.department_id,
      programId: ["adviser", "department_head"].includes(input.role) ? null : input.program_id,
    });
    const user = await userModel.findSafeById(id);
    try {
      await emailVerification.issue(user);
    } catch (error) {
      // The account exists; the student can still request a new link from sign-in.
      console.error("Verification link creation failed:", error.code || error.message);
    }

    return res.status(201).json({
      success: true,
      message: "Account created. Check your email for a link to verify your account before signing in.",
      data: { user: toSafeUser(user), verification_required: true },
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    if (error.code === "ER_DUP_ENTRY") {
      return res
        .status(409)
        .json({ success: false, message: "Email is already registered" });
    }
    return respondWithServerError(res, error, "Registration failed");
  }
}

// Checks the password, then the account state. Returns the user, or the error response to send.
async function checkCredentials(input) {
  const validationError = validateLogin(input);
  if (validationError) return { status: 400, body: { success: false, message: validationError } };

  const user = await userModel.findByEmail(input.email.trim().toLowerCase());
  if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
    return { status: 401, body: { success: false, message: "Invalid email or password" } };
  }
  if (!Boolean(Number(user.is_active))) {
    return { status: 403, body: { success: false, message: "This account is inactive" } };
  }
  if (!user.email_verified_at) {
    return {
      status: 403,
      body: {
        success: false,
        code: "EMAIL_NOT_VERIFIED",
        message: "Verify your email before signing in. Check your inbox for the verification link.",
      },
    };
  }
  const blocked = accountError(user);
  if (blocked) return { status: 403, body: blocked };
  const enrollmentBlocked = await require('../services/enrollmentEligibilityService').restriction(user);
  if (enrollmentBlocked) return { status:403,body:enrollmentBlocked };
  return { user };
}

async function login(req, res) {
  const input = req.body && typeof req.body === "object" ? req.body : {};

  try {
    const { user, status, body } = await checkCredentials(input);
    if (!user) return res.status(status).json(body);

    const blocked = accountError(user);
    if (blocked) return res.status(403).json(blocked);
    const token = await issueToken(user, input.auto_logout !== false);
    return res.json({
      success: true,
      message: "Login successful",
      data: { user: toSafeUser(user), token },
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success:false,code:error.code,message:error.message });
    return respondWithServerError(res, error, "Login failed");
  }
}

// Mobile sign-in, step 1: the password is correct, so email a one-time code instead of a token.
async function requestLoginCode(req, res) {
  const input = req.body && typeof req.body === "object" ? req.body : {};

  try {
    const { user, status, body } = await checkCredentials(input);
    if (!user) return res.status(status).json(body);

    const { challengeToken, expiresInMinutes, delivery } = await loginCode.issue(user);
    await delivery;
    return res.json({
      success: true,
      message: "We sent a 6-digit sign-in code to your email.",
      data: { challenge_token: challengeToken, expires_in_minutes: expiresInMinutes },
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return respondWithServerError(res, error, "Sign-in code request failed");
  }
}

// Mobile sign-in, step 2: a correct code finishes the sign-in like /login does.
async function verifyLoginCode(req, res) {
  const input = req.body && typeof req.body === "object" ? req.body : {};
  const validationError = validateVerifyLoginCode(input);
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  try {
    const userId = await loginCode.verify(input.challenge_token, input.code);
    const user = await userModel.findSafeById(userId);
    if (!user || !Boolean(Number(user.is_active))) {
      return res.status(403).json({ success: false, message: "This account is inactive" });
    }
    if (!user.email_verified_at) {
      return res.status(403).json({
        success: false,
        code: "EMAIL_NOT_VERIFIED",
        message: "Verify your email before signing in. Check your inbox for the verification link.",
      });
    }

    const blocked = accountError(user);
    if (blocked) return res.status(403).json(blocked);
    const token = await issueToken(user, input.auto_logout !== false);
    return res.json({
      success: true,
      message: "Login successful",
      data: { user: toSafeUser(user), token },
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return respondWithServerError(res, error, "Sign-in code verification failed");
  }
}

async function currentUser(req, res) {
  try {
    const user = await userModel.findSafeById(req.user.id);
    if (!user || !Boolean(Number(user.is_active))) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const blocked = accountError(user);
    if (blocked) return res.status(403).json(blocked);
    return res.json({
      success: true,
      message: "Authenticated user",
      data: { user: toSafeUser(user) },
    });
  } catch (error) {
    return respondWithServerError(res, error, "User lookup failed");
  }
}

async function forgotPassword(req, res) {
  const input = req.body && typeof req.body === "object" ? req.body : {};
  const validationError = validateForgotPassword(input);
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  try {
    await passwordReset.requestReset(input.email.trim().toLowerCase());
    return res.json({
      success: true,
      message: "If an account exists for that email, a password reset link has been sent.",
    });
  } catch (error) {
    return respondWithServerError(res, error, "Password reset request failed");
  }
}

async function resetPassword(req, res) {
  const input = req.body && typeof req.body === "object" ? req.body : {};
  const validationError = validateResetPassword(input);
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  try {
    await passwordReset.resetPassword(input.token, input.password);
    return res.json({ success: true, message: "Your password has been reset. You can now sign in." });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return respondWithServerError(res, error, "Password reset failed");
  }
}

// Mobile reset, step 1. Always 200 with a challenge so the response never reveals whether an account exists.
async function forgotPasswordCode(req, res) {
  const input = req.body && typeof req.body === "object" ? req.body : {};
  const validationError = validateForgotPassword(input);
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  try {
    const { challengeToken, expiresInMinutes } = await passwordReset.requestResetCode(input.email.trim().toLowerCase());
    return res.json({
      success: true,
      message: "If an account exists for that email, a 6-digit reset code has been sent.",
      data: { challenge_token: challengeToken, expires_in_minutes: expiresInMinutes },
    });
  } catch (error) {
    return respondWithServerError(res, error, "Password reset code request failed");
  }
}

// Mobile reset, step 2.
async function resetPasswordCode(req, res) {
  const input = req.body && typeof req.body === "object" ? req.body : {};
  const validationError = validateResetPasswordCode(input);
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  try {
    await passwordReset.resetPasswordWithCode(input.challenge_token, input.code, input.password);
    return res.json({ success: true, message: "Your password has been reset. You can now sign in." });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return respondWithServerError(res, error, "Password reset failed");
  }
}

async function verifyEmail(req, res) {
  const input = req.body && typeof req.body === "object" ? req.body : {};
  const validationError = validateVerifyEmail(input);
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  try {
    const result = await emailVerification.verify(input.token);
    return res.json({ success: true, message: result?.pendingEnrollment ? "Your account has been successfully registered and your email has been verified. However, your enrollment has not yet been verified. Please contact your department head to confirm your eligibility." : result?.pendingAdviser ? "Your email has been verified. Your adviser account is awaiting Department Head approval." : "Your email has been verified. You can sign in once any required account approval is complete." });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return respondWithServerError(res, error, "Email verification failed");
  }
}

async function resendVerification(req, res) {
  const input = req.body && typeof req.body === "object" ? req.body : {};
  const validationError = validateForgotPassword(input);
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  try {
    await emailVerification.resend(input.email.trim().toLowerCase());
    return res.json({
      success: true,
      message: "If that account still needs verification, a new verification link has been sent.",
    });
  } catch (error) {
    return respondWithServerError(res, error, "Verification resend failed");
  }
}

async function academicOptions(req, res, next) {
  try { res.json({ success: true, data: await academicProfile.options() }); } catch (error) { next(error); }
}
async function updateAcademicProfile(req, res, next) {
  try { await academicProfile.update(req.user.id, req.body || {}); res.json({ success: true, message: "Academic information updated." }); } catch (error) { next(error); }
}
async function changePassword(req, res, next) {
  const input = req.body || {};
  const error = validateChangePassword(input);
  if (error) return res.status(400).json({ success: false, message: error });
  try {
    const hash = await bcrypt.hash(input.password, SALT_ROUNDS);
    if (!(await userModel.updatePassword(req.user.id, hash))) {
      return res.status(403).json({ success: false, message: "Your account is unavailable or inactive." });
    }
    return res.json({ success: true, message: "Password updated." });
  } catch (error) { return next(error); }
}

async function updateAccountInfo(req, res, next) {
  const { first_name: firstName, last_name: lastName } = req.body || {};
  const studentNumber = req.body?.student_number;
  if (studentNumber !== undefined && (req.user.role !== "student" || typeof studentNumber !== "string" || studentNumber.trim().length > 50 || (studentNumber.trim() && !/^[A-Za-z0-9 -]+$/.test(studentNumber.trim())))) {
    return res.status(400).json({ success: false, message: "Student ID must be up to 50 letters, numbers, spaces or hyphens and is only available to students." });
  }
  if (typeof firstName !== "string" || typeof lastName !== "string" || !firstName.trim() || !lastName.trim() || firstName.trim().length > 100 || lastName.trim().length > 100) {
    return res.status(400).json({ success: false, message: "Enter a first and last name of up to 100 characters each." });
  }
  try {
    if (!(await userModel.updateAccountInfo(req.user.id, firstName.trim(), lastName.trim(), studentNumber === undefined ? undefined : studentNumber.trim() || null))) {
      return res.status(403).json({ success: false, message: "Your account is unavailable or inactive." });
    }
    const user = await userModel.findSafeById(req.user.id);
    return res.json({ success: true, data: toSafeUser(user) });
  } catch (error) { return next(error); }
}

module.exports = { register, login, requestLoginCode, verifyLoginCode, forgotPasswordCode, resetPasswordCode, forgotPassword, resetPassword, verifyEmail, resendVerification, currentUser, academicOptions, updateAcademicProfile, changePassword, updateAccountInfo };
