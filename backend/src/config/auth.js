// true: EVSU-only email; false: any valid email (web and mobile).
// Restart backend after changing; REQUIRE_EVSU_EMAIL in .env overrides this.
const REQUIRE_EVSU_EMAIL = true;

// Verification is mandatory for every newly created account.

module.exports = {
  get requireEvsuEmail() {
    return process.env.REQUIRE_EVSU_EMAIL === undefined
      ? REQUIRE_EVSU_EMAIL
      : process.env.REQUIRE_EVSU_EMAIL.trim().toLowerCase() !== "false";
  },
  get sendRegistrationVerification() {
    return true;
  },
};
