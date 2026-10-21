const crypto = require('node:crypto');
const pushTokenModel = require('../models/pushTokenModel');

// Expo's push service delivers to FCM (Android) and APNs (iOS) for the app.
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH_SIZE = 100; // Expo accepts up to 100 messages per request.

/** One message per device token of each notification's recipient. */
function buildMessages(notifications, tokens) {
  const byUser = new Map();
  for (const { user_id, token } of tokens) {
    if (!byUser.has(user_id)) byUser.set(user_id, []);
    byUser.get(user_id).push(token);
  }
  return notifications.flatMap(n => (byUser.get(n.user_id) || []).map(to => ({
    to,
    title: n.title,
    body: n.message,
    sound: 'default',
    priority: 'high',
    channelId: 'default',
    data: { ...(n.type === 'adviser_account_request' ? { type: n.type } : {}), notificationId: n.id, manuscriptId: n.manuscript_id ?? null },
  })));
}

/** Sends messages; returns tokens Expo reports as no longer registered. */
async function send(messages, fetchImpl = fetch) {
  const stale = [];
  for (let i = 0; i < messages.length; i += BATCH_SIZE) {
    const batch = messages.slice(i, i + BATCH_SIZE);
    const response = await fetchImpl(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: 'Bearer ' + process.env.EXPO_ACCESS_TOKEN } : {}),
      },
      body: JSON.stringify(batch),
    });
    if (!response.ok) throw new Error('Expo push request failed with status ' + response.status);
    const result = await response.json();
    (result.data || []).forEach((ticket, index) => {
      if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') stale.push(batch[index].to);
    });
  }
  return stale;
}

/** Pushes every unsent notification once. Returns how many messages were sent. */
async function dispatchPending({ connection, fetchImpl = fetch, limit = 100 } = {}) {
  const notifications = await pushTokenModel.claimPending(crypto.randomUUID(), limit, connection);
  if (!notifications.length) return 0;
  const userIds = [...new Set(notifications.map(n => n.user_id))];
  const messages = buildMessages(notifications, await pushTokenModel.tokensFor(userIds, connection));
  if (!messages.length) return 0;
  const stale = await send(messages, fetchImpl);
  await pushTokenModel.removeTokens(stale, connection);
  return messages.length;
}

/**
 * Polls for new notifications. Every feature that inserts into
 * `notifications` gets push delivery without changes. Set
 * PUSH_NOTIFICATIONS_ENABLED=false to turn it off.
 */
function start(intervalMs = Number(process.env.PUSH_POLL_INTERVAL_MS) || 15000) {
  if (process.env.PUSH_NOTIFICATIONS_ENABLED === 'false') return null;
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try { await dispatchPending(); }
    catch (error) { console.error('Push notification dispatch failed:', error.code || error.message); }
    finally { running = false; }
  }, intervalMs);
  timer.unref();
  return timer;
}

module.exports = { buildMessages, send, dispatchPending, start, EXPO_PUSH_URL };
