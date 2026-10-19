const crypto = require("crypto");

// Single-use email link tokens: the raw token goes in the link, only its SHA-256 hash is stored.
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

function newToken() {
  return crypto.randomBytes(32).toString("hex");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function appLink(pathname, token) {
  let origin;
  try { origin = new URL(process.env.PUBLIC_APP_ORIGIN); } catch {}
  if (!origin || !/^https?:$/.test(origin.protocol)) {
    throw new Error("PUBLIC_APP_ORIGIN must be the public frontend origin to send email links.");
  }
  return new URL(`${pathname}?token=${token}`, origin).toString();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

module.exports = { TOKEN_PATTERN, newToken, hashToken, appLink, escapeHtml };
