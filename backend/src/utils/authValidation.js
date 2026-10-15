const EMAIL_PATTERN = /^[^\s@]+@evsu\.edu\.ph$/i;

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

  if (role !== undefined && role !== "student") {
    return "Public registration is only available for the student role";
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

module.exports = { validateRegistration, validateLogin };
