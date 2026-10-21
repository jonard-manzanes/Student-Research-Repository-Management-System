// true: send registration verification links; false: proceed without emailing a link.
// Restart the backend after changing this value. The environment variable can override it.
const SEND_REGISTRATION_VERIFICATION = false;

module.exports = {
  get sendRegistrationVerification() {
    return process.env.SEND_REGISTRATION_VERIFICATION === undefined
      ? SEND_REGISTRATION_VERIFICATION
      : process.env.SEND_REGISTRATION_VERIFICATION !== "false";
  },
};
