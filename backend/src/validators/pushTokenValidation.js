// Expo push tokens look like ExponentPushToken[xxxxxxxx] (or ExpoPushToken[…]).
const TOKEN = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{1,200}\]$/;
const PLATFORMS = ['ios', 'android'];

function fail(message) { throw Object.assign(new Error(message), { statusCode: 400 }); }

function token(body) {
  if (!body || typeof body !== 'object' || typeof body.token !== 'string' || !TOKEN.test(body.token)) fail('A valid Expo push token is required.');
  return body.token;
}

function register(body) {
  const value = token(body);
  if (!PLATFORMS.includes(body.platform)) fail('Platform must be ios or android.');
  return { token: value, platform: body.platform };
}

module.exports = { register, token };
