const model = require('../models/presenceModel');
const { hashToken } = require('../utils/authTokens');

function identity(token, expiration, persistent = false) {
  // DATETIME sentinel for explicitly persistent, server-signed sessions.
  if (persistent && expiration === undefined) expiration = 253402214400;
  if (!Number.isSafeInteger(expiration) || expiration * 1000 <= Date.now()) {
    throw Object.assign(new Error('Your session has expired. Please sign in again.'), { statusCode: 401 });
  }
  return { tokenHash: hashToken(token), expiresAt: new Date(expiration * 1000).toISOString().slice(0, 19).replace('T', ' ') };
}

async function openSession(userId, token, expiration, persistent = false) {
  const session = identity(token, expiration, persistent);
  await model.heartbeat(userId, session.tokenHash, session.expiresAt);
  if (!await model.valid(userId, session.tokenHash)) {
    throw Object.assign(new Error('This account is unavailable.'), { statusCode: 403 });
  }
}

async function heartbeat(userId, session) {
  await model.heartbeat(userId, session.tokenHash, session.expiresAt);
  if (!await model.valid(userId, session.tokenHash)) {
    throw Object.assign(new Error('Your session is no longer active. Please sign in again.'), { statusCode: 401 });
  }
  return model.status(userId);
}

async function offline(userId, session) {
  await model.offline(userId, session.tokenHash, session.expiresAt);
  return model.status(userId);
}

function startCleanup() {
  const timer = setInterval(() => model.prune().catch(error => console.error('Presence cleanup failed:', error.code || error.message)), 60 * 60 * 1000);
  timer.unref();
  return timer;
}

module.exports = { identity, openSession, heartbeat, offline, status: model.status, valid: model.valid, startCleanup };
