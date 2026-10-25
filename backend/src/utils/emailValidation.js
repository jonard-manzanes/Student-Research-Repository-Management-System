const authConfig = require("../config/auth");

function validateEmail(email) {
  const restricted = authConfig.requireEvsuEmail;
  const pattern = restricted ? /^[^\s@]+@evsu\.edu\.ph$/i : /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
  if (typeof email !== "string" || email.trim().length > 254 || !pattern.test(email.trim())) {
    return restricted
      ? "Use a valid EVSU email address ending in @evsu.edu.ph"
      : "Use a valid email address";
  }
  return null;
}

module.exports = { validateEmail };
