const { validateEmail } = require("./emailValidation");

const { TOKEN_PATTERN } = require("./authTokens");

function validatePasswordStrength(password) {
  if (typeof password !== "string") return "password is required";
  const passwordBytes = Buffer.byteLength(password, "utf8");
  if (passwordBytes < 8 || passwordBytes > 72) return "Password must be between 8 and 72 bytes";
  if (!/[A-Z]/.test(password)) return "Password must include at least one uppercase letter";
  if (!/[a-z]/.test(password)) return "Password must include at least one lowercase letter";
  if (!/[0-9]/.test(password)) return "Password must include at least one number";
  if (!/[^A-Za-z0-9]/.test(password)) return "Password must include at least one special character";
  return null;
}

function validateRegistration(input) {
  const { first_name: firstName, middle_initial: middleInitial, last_name: lastName, email, password, role } = input;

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
  if (middleInitial !== undefined && middleInitial !== null && (typeof middleInitial !== "string" || middleInitial.trim().length > 10)) return "Middle initial must be 10 characters or fewer";

  const emailError = validateEmail(email);
  if (emailError) return emailError;

  const passwordError = validatePasswordStrength(password);
  if (passwordError) return passwordError;

  if (role !== undefined && !["student", "adviser", "department_head"].includes(role)) {
    return "Public registration is only available for student, adviser, or Department Head roles";
  }

  if (role === "adviser" || role === "department_head") {
    if (!Number.isSafeInteger(input.department_id) || input.department_id < 1) return "Select a valid department.";
    if (input.program_id != null) return "Faculty members must not select a program.";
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

  const emailError = validateEmail(email);
  if (emailError) return emailError;

  return null;
}

function validateForgotPassword(input) {
  const { email } = input;
  if (typeof email !== "string" || !email.trim()) return "email is required";
  const emailError = validateEmail(email);
  if (emailError) return emailError;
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
  return validatePasswordStrength(input.password);
}

function validateResetPassword(input) {
  const { token, password } = input;
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) {
    return "This reset link is invalid or has expired. Request a new one.";
  }
  return validatePasswordStrength(password);
}

function validateChangePassword(input) {
  return validatePasswordStrength(input.password);
}

module.exports = { validatePasswordStrength, validateRegistration, validateLogin, validateForgotPassword, validateResetPassword, validateVerifyEmail, validateVerifyLoginCode, validateResetPasswordCode, validateChangePassword };
