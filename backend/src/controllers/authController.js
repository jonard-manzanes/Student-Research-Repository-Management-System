const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const userModel = require("../models/userModel");
const {
  validateRegistration,
  validateLogin,
} = require("../utils/authValidation");

const academicProfile = require("../services/academicProfileService");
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
    last_name: user.last_name,
    email: user.email,
    role: user.role,
    is_active: Boolean(Number(user.is_active)),
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

function issueToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    getJwtSecret(),
    { subject: String(user.id), expiresIn: TOKEN_LIFETIME },
  );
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
    await academicProfile.validateSelection(input);
    const existingUser = await userModel.findByEmail(email);
    if (existingUser) {
      return res
        .status(409)
        .json({ success: false, message: "Email is already registered" });
    }

    const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
    const id = await userModel.create({
      firstName: input.first_name.trim(),
      lastName: input.last_name.trim(),
      email,
      passwordHash,
      role: "student",
      departmentId: input.department_id,
      programId: input.program_id,
    });
    const user = await userModel.findSafeById(id);

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      data: { user: toSafeUser(user) },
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

async function login(req, res) {
  const input = req.body && typeof req.body === "object" ? req.body : {};
  const validationError = validateLogin(input);
  if (validationError) {
    return res.status(400).json({ success: false, message: validationError });
  }

  try {
    const user = await userModel.findByEmail(input.email.trim().toLowerCase());

    if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (!Boolean(Number(user.is_active))) {
      return res.status(403).json({
        success: false,
        message: "This account is inactive",
      });
    }

    const token = issueToken(user);
    return res.json({
      success: true,
      message: "Login successful",
      data: { user: toSafeUser(user), token },
    });
  } catch (error) {
    return respondWithServerError(res, error, "Login failed");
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

    return res.json({
      success: true,
      message: "Authenticated user",
      data: { user: toSafeUser(user) },
    });
  } catch (error) {
    return respondWithServerError(res, error, "User lookup failed");
  }
}

async function academicOptions(req, res, next) {
  try { res.json({ success: true, data: await academicProfile.options() }); } catch (error) { next(error); }
}
async function updateAcademicProfile(req, res, next) {
  try { await academicProfile.update(req.user.id, req.body || {}); res.json({ success: true, message: "Academic information updated." }); } catch (error) { next(error); }
}
module.exports = { register, login, currentUser, academicOptions, updateAcademicProfile };
