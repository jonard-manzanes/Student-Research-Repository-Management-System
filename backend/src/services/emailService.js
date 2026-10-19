const nodemailer = require("nodemailer");

let transporter;

function isConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
    });
  }
  return transporter;
}

async function send({ to, subject, text, html }) {
  if (!isConfigured()) throw Object.assign(new Error("Email delivery is not configured."), { code: "SMTP_NOT_CONFIGURED" });
  await getTransporter().sendMail({ from: process.env.SMTP_FROM, to, subject, text, html });
}

// Without SMTP, development servers print the message's link instead of failing.
async function sendOrLog(mail, devLogLine) {
  if (!module.exports.isConfigured()) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP is not configured; email was not sent.");
    console.log(`[dev] ${devLogLine}`);
    return;
  }
  await module.exports.send(mail);
}

module.exports = { isConfigured, send, sendOrLog };
