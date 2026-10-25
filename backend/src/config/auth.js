// true: EVSU-only email; false: any valid email (web and mobile).
// Restart backend after changing; REQUIRE_EVSU_EMAIL in .env overrides this.
const REQUIRE_EVSU_EMAIL = true;

// true: send registration verification links; false: proceed without emailing a link.
// Restart the backend after changing this value. The environment variable can override it.
const SEND_REGISTRATION_VERIFICATION = false;

module.exports = {
  get requireEvsuEmail() {
    return process.env.REQUIRE_EVSU_EMAIL === undefined
      ? REQUIRE_EVSU_EMAIL
      : process.env.REQUIRE_EVSU_EMAIL.trim().toLowerCase() !== "false";
  },
  get sendRegistrationVerification() {
    return process.env.SEND_REGISTRATION_VERIFICATION === undefined
      ? SEND_REGISTRATION_VERIFICATION
      : process.env.SEND_REGISTRATION_VERIFICATION !== "false";
  },
};
