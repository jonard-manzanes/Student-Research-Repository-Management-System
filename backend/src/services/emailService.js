const nodemailer = require("nodemailer");
const addressParser = require("nodemailer/lib/addressparser");

const value = key => (process.env[key] || "").trim();
const sender = provider => value(`${provider}_FROM`) || value("EMAIL_FROM");
const timeout = () => {
  const ms = Number(value("EMAIL_TIMEOUT_MS"));
  return Number.isInteger(ms) && ms >= 100 && ms <= 60000 ? ms : 10000;
};

function providers() {
  return [
    value("RESEND_API_KEY") && sender("RESEND") && "resend",
    value("BREVO_API_KEY") && sender("BREVO") && "brevo",
    value("SMTP_HOST") && value("SMTP_FROM") && "smtp",
  ].filter(Boolean);
}

function isConfigured() {
  return providers().length > 0;
}

function addresses(input) {
  const parsed = addressParser(Array.isArray(input) ? input.join(",") : input || "");
  if (!parsed.length || parsed.some(item => !item.address || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(item.address))) {
    throw Object.assign(new Error("A valid email address is required."), { code: "EMAIL_INVALID_MESSAGE" });
  }
  return parsed.map(({ address, name }) => ({ email: address, ...(name ? { name } : {}) }));
}

async function sendApi(provider, mail) {
  const from = sender(provider.toUpperCase());
  const [senderAddress] = addresses(from);
  const recipients = addresses(mail.to);
  const resend = provider === "resend";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout());
  try {
    const response = await fetch(resend ? "https://api.resend.com/emails" : "https://api.brevo.com/v3/smtp/email", {
      method: "POST", signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(resend ? { Authorization: `Bearer ${value("RESEND_API_KEY")}` } : { "api-key": value("BREVO_API_KEY") }),
      },
      body: JSON.stringify(resend
        ? { from, to: recipients.map(item => item.name ? `${item.name} <${item.email}>` : item.email), subject: mail.subject, text: mail.text, html: mail.html }
        : { sender: senderAddress, to: recipients, subject: mail.subject, textContent: mail.text, htmlContent: mail.html }),
    });
    if (!response.ok) {
      // Provider response bodies may contain message data; never log them.
      await response.body?.cancel();
      throw Object.assign(new Error("Email provider rejected the request."), { status: response.status });
    }
    const result = await response.json();
    const messageId = resend ? result.id : result.messageId;
    if (!messageId) throw new Error("Email provider returned no message ID.");
    return { provider, messageId };
  } finally {
    clearTimeout(timer);
  }
}

async function sendSmtp(mail) {
  const port = Number(value("SMTP_PORT")) || 587;
  const transport = nodemailer.createTransport({
    host: value("SMTP_HOST"), port,
    secure: value("SMTP_SECURE") ? value("SMTP_SECURE") === "true" : port === 465,
    auth: value("SMTP_USER") ? { user: value("SMTP_USER"), pass: process.env.SMTP_PASSWORD } : undefined,
    connectionTimeout: timeout(), greetingTimeout: timeout(), socketTimeout: timeout(),
  });
  try {
    const result = await transport.sendMail({ from: value("SMTP_FROM"), ...mail });
    if (!result.accepted?.length) throw new Error("SMTP accepted no recipients.");
    // Do not resend a partially accepted message to all recipients.
    return { provider: "smtp", messageId: result.messageId, rejected: result.rejected || [] };
  } finally {
    transport.close();
  }
}

async function send({ to, subject, text, html }) {
  addresses(to);
  if (typeof subject !== "string" || !subject.trim() || /[\r\n]/.test(subject) ||
      ![text, html].some(body => typeof body === "string" && body.trim())) {
    throw Object.assign(new Error("Email subject and content are required."), { code: "EMAIL_INVALID_MESSAGE" });
  }
  const configured = providers();
  if (!configured.length) throw Object.assign(new Error("Email delivery is not configured."), { code: "EMAIL_NOT_CONFIGURED" });
  const attempts = [];
  for (const provider of configured) {
    try {
      return await (provider === "smtp" ? sendSmtp({ to, subject, text, html }) : sendApi(provider, { to, subject, text, html }));
    } catch (error) {
      const failure = { provider, code: error.name === "AbortError" ? "EMAIL_TIMEOUT" : "EMAIL_PROVIDER_FAILED", ...(error.status ? { status: error.status } : {}) };
      attempts.push(failure);
      console.warn("Email provider attempt failed:", failure);
    }
  }
  throw Object.assign(new Error("All configured email providers failed."), { code: "EMAIL_DELIVERY_FAILED", attempts });
}

async function sendOrLog(mail, devLogLine) {
  if (!module.exports.isConfigured()) {
    if (process.env.NODE_ENV === "production") throw Object.assign(new Error("Email delivery is not configured; email was not sent."), { code: "EMAIL_NOT_CONFIGURED" });
    console.log(`[dev] ${devLogLine}`);
    return;
  }
  return module.exports.send(mail);
}

module.exports = { isConfigured, send, sendOrLog };
