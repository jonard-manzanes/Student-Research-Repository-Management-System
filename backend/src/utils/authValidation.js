const EMAIL_PATTERN = /^[^\s@]+@evsu\.edu\.ph$/i;

const { TOKEN_PATTERN } = require("./authTokens");

function validateRegistration(input) {
  const { first_name: firstName, last_name: lastName, email, password, role } = input;

  if (
    typeof firstName !== "string" ||
    typeof lastName !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string" ||
    !firstName.trim() ||
    !lastName.trim() ||
    !email.trim() ||
    !password
  ) {
    return "first_name, last_name, email, and password are required";
  }

  if (firstName.trim().length > 100 || lastName.trim().length > 100) {
    return "First and last names must be 100 characters or fewer";
  }

  if (email.trim().length > 254 || !EMAIL_PATTERN.test(email.trim())) {
    return "Use a valid EVSU email address ending in @evsu.edu.ph";
  }

  const passwordBytes = Buffer.byteLength(password, "utf8");
  if (passwordBytes < 8 || passwordBytes > 72) {
    return "Password must be between 8 and 72 bytes";
  }

  if (role !== undefined && !["student", "adviser"].includes(role)) {
    return "Public registration is only available for student or adviser roles";
  }

  if (role === "adviser") {
    if (!Number.isSafeInteger(input.department_id) || input.department_id < 1) return "Select a valid department.";
    if (input.program_id != null) return "Advisers must not select a program.";
    return null;
  }
  if (!Number.isSafeInteger(input.department_id) || input.department_id < 1 || !Number.isSafeInteger(input.program_id) || input.program_id < 1) return "Select a valid department and program.";
  return null;
}

function validateLogin(input) {
  const { email, password } = input;

  if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
    return "email and password are required";
  }

  if (email.trim().length > 254 || !EMAIL_PATTERN.test(email.trim())) {
    return "Use a valid EVSU email address ending in @evsu.edu.ph";
  }

  return null;
}

function validateForgotPassword(input) {
  const { email } = input;
  if (typeof email !== "string" || !email.trim()) return "email is required";
  if (email.trim().length > 254 || !EMAIL_PATTERN.test(email.trim())) {
    return "Use a valid EVSU email address ending in @evsu.edu.ph";
  }
  return null;
}

function validateVerifyEmail(input) {
  if (typeof input.token !== "string" || !TOKEN_PATTERN.test(input.token)) {
    return "This verification link is invalid or has expired. Request a new one.";
  }
  return null;
}

function validateVerifyLoginCode(input) {
  if (typeof input.challenge_token !== "string" || !TOKEN_PATTERN.test(input.challenge_token)) {
    return "This code has expired or is no longer valid. Request a new one.";
  }
  if (typeof input.code !== "string" || !/^\d{6}$/.test(input.code)) {
    return "Enter the 6-digit code from your email.";
  }
  return null;
}

function validateResetPasswordCode(input) {
  const codeError = validateVerifyLoginCode(input);
  if (codeError) return codeError;
  if (typeof input.password !== "string") return "password is required";
  const passwordBytes = Buffer.byteLength(input.password, "utf8");
  if (passwordBytes < 8 || passwordBytes > 72) {
    return "Password must be between 8 and 72 bytes";
  }
  return null;
}

function validateResetPassword(input) {
  const { token, password } = input;
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) {
    return "This reset link is invalid or has expired. Request a new one.";
  }
  if (typeof password !== "string") return "password is required";
  const passwordBytes = Buffer.byteLength(password, "utf8");
  if (passwordBytes < 8 || passwordBytes > 72) {
    return "Password must be between 8 and 72 bytes";
  }
  return null;
}

function validateChangePassword(input) {
  if (typeof input.password !== "string") return "password is required";
  const bytes = Buffer.byteLength(input.password, "utf8");
  return bytes < 8 || bytes > 72 ? "Password must be between 8 and 72 bytes" : null;
}

module.exports = { validateRegistration, validateLogin, validateForgotPassword, validateResetPassword, validateVerifyEmail, validateVerifyLoginCode, validateResetPasswordCode, validateChangePassword };
