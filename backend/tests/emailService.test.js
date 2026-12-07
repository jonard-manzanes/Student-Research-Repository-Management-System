const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');
const email = require('../src/services/emailService');
let env, originalFetch, originalTransport, originalWarn, originalLog, calls, warnings, smtpOptions, closed;
const mail = { to: 'Student <student@example.edu>', subject: 'Verification', text: 'private token', html: '<p>private token</p>' };
beforeEach(() => {
  env = { ...process.env };
  for (const key of ['RESEND_API_KEY', 'BREVO_API_KEY', 'EMAIL_FROM', 'RESEND_FROM', 'BREVO_FROM', 'SMTP_HOST', 'SMTP_FROM', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_PORT', 'SMTP_SECURE', 'EMAIL_TIMEOUT_MS']) delete process.env[key];
  originalFetch = global.fetch; originalTransport = nodemailer.createTransport;
  originalWarn = console.warn; originalLog = console.log;
  calls = []; warnings = []; closed = false;
  console.warn = (...args) => warnings.push(args);
  console.log = () => {};
  process.env.EMAIL_FROM = 'Repository <mail@example.edu>';
  process.env.RESEND_API_KEY = 'resend-secret'; process.env.BREVO_API_KEY = 'brevo-secret';
  process.env.SMTP_HOST = 'smtp.gmail.com'; process.env.SMTP_FROM = 'Gmail <backup@example.edu>';
  nodemailer.createTransport = options => {
    smtpOptions = options;
    return { sendMail: async message => { calls.push(['smtp', message]); return { accepted: ['student@example.edu'], messageId: 'smtp-id' }; }, close: () => { closed = true; } };
  };
  global.fetch = async (url, options) => {
    calls.push([url, options]);
    return { ok: true, json: async () => url.includes('resend') ? { id: 'resend-id' } : { messageId: 'brevo-id' } };
  };
});
afterEach(() => {
  process.env = env; global.fetch = originalFetch; nodemailer.createTransport = originalTransport;
  console.warn = originalWarn; console.log = originalLog;
});
const reject = status => ({ ok: false, status });

test('Resend is primary and preserves content, recipients and sender', async () => {
  assert.equal(email.isConfigured(), true);
  assert.deepEqual(await email.send(mail), { provider: 'resend', messageId: 'resend-id' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://api.resend.com/emails');
  assert.equal(calls[0][1].headers.Authorization, 'Bearer resend-secret');
  assert.deepEqual(JSON.parse(calls[0][1].body), { from: process.env.EMAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html });
});

test('Resend rejection falls back to Brevo with its API schema', async () => {
  const fetchSuccess = global.fetch;
  global.fetch = async (url, options) => url.includes('resend') ? (calls.push([url, options]), reject(429)) : fetchSuccess(url, options);
  process.env.BREVO_FROM = 'Secondary <secondary@example.edu>';
  assert.equal((await email.send(mail)).provider, 'brevo');
  assert.equal(calls.length, 2);
  assert.equal(calls[1][0], 'https://api.brevo.com/v3/smtp/email');
  assert.equal(calls[1][1].headers['api-key'], 'brevo-secret');
  assert.deepEqual(JSON.parse(calls[1][1].body), { sender: { email: 'secondary@example.edu', name: 'Secondary' }, to: [{ email: 'student@example.edu', name: 'Student' }], subject: mail.subject, textContent: mail.text, htmlContent: mail.html });
});

test('API failures fall back to bounded Gmail SMTP and close transport', async () => {
  global.fetch = async (url) => { calls.push([url]); throw new Error('private provider error'); };
  process.env.SMTP_USER = 'backup@example.edu'; process.env.SMTP_PASSWORD = 'smtp-secret';
  assert.equal((await email.send(mail)).provider, 'smtp');
  assert.deepEqual(calls.map(call => call[0]), ['https://api.resend.com/emails', 'https://api.brevo.com/v3/smtp/email', 'smtp']);
  assert.equal(smtpOptions.connectionTimeout, 10000); assert.equal(smtpOptions.socketTimeout, 10000);
  assert.deepEqual(smtpOptions.auth, { user: 'backup@example.edu', pass: 'smtp-secret' });
  assert.equal(closed, true);
  assert.doesNotMatch(JSON.stringify(warnings), /secret|private|student@example/);
});

test('API timeout aborts request and advances to next provider', async () => {
  process.env.EMAIL_TIMEOUT_MS = '100';
  const fetchSuccess = global.fetch;
  global.fetch = (url, options) => url.includes('resend') ? new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
  }) : fetchSuccess(url, options);
  assert.equal((await email.send(mail)).provider, 'brevo');
  assert.equal(warnings[0][1].code, 'EMAIL_TIMEOUT');
});

test('missing providers are skipped, including legacy SMTP-only configuration', async () => {
  delete process.env.RESEND_API_KEY; delete process.env.BREVO_API_KEY; delete process.env.EMAIL_FROM;
  assert.equal(email.isConfigured(), true);
  assert.equal((await email.send(mail)).provider, 'smtp');
  assert.equal(calls.length, 1);
});

test('all failures produce a sanitized aggregate error and close SMTP', async () => {
  global.fetch = async () => reject(503);
  nodemailer.createTransport = () => ({ sendMail: async () => { throw new Error('smtp-secret'); }, close: () => { closed = true; } });
  await assert.rejects(email.send(mail), error => {
    assert.equal(error.code, 'EMAIL_DELIVERY_FAILED');
    assert.deepEqual(error.attempts.map(item => item.provider), ['resend', 'brevo', 'smtp']);
    assert.doesNotMatch(JSON.stringify(error), /secret|private token/);
    return true;
  });
  assert.equal(closed, true);
});

test('malformed success response falls back rather than reporting success', async () => {
  const fetchSuccess = global.fetch;
  global.fetch = async (url, options) => url.includes('resend') ? { ok: true, json: async () => ({}) } : fetchSuccess(url, options);
  assert.equal((await email.send(mail)).provider, 'brevo');
});

test('invalid mail fails before contacting providers', async () => {
  for (const invalid of [{ ...mail, to: 'invalid' }, { ...mail, subject: 'bad\r\nheader' }, { ...mail, text: '', html: '' }]) {
    await assert.rejects(email.send(invalid), { code: 'EMAIL_INVALID_MESSAGE' });
  }
  assert.equal(calls.length, 0);
});

test('no configuration logs only in development; configured failure never logs message', async () => {
  delete process.env.RESEND_API_KEY; delete process.env.BREVO_API_KEY; delete process.env.SMTP_HOST;
  assert.equal(email.isConfigured(), false);
  process.env.NODE_ENV = 'production';
  await assert.rejects(email.sendOrLog(mail, 'private link'), { code: 'EMAIL_NOT_CONFIGURED' });
  process.env.NODE_ENV = 'development';
  const logs = []; console.log = line => logs.push(line);
  await email.sendOrLog(mail, 'private link');
  assert.deepEqual(logs, ['[dev] private link']);
  process.env.RESEND_API_KEY = 'key';
  global.fetch = async () => reject(401);
  await assert.rejects(email.sendOrLog(mail, 'private link'), { code: 'EMAIL_DELIVERY_FAILED' });
  assert.equal(logs.length, 1);
});
