const crypto = require('node:crypto');
const model = require('../models/profilePhotoModel');
const r2 = require('./r2Service');

const MAX_PROFILE_PHOTO_SIZE = 2 * 1024 * 1024;
const contentTypes = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });

// Trust file signatures, not client-supplied names or MIME types.
function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}
const contentTypeFor = key => contentTypes[String(key).split('.').pop()] || 'application/octet-stream';

async function activeUser(userId) {
  const user = await model.find(userId);
  if (!user || !Number(user.is_active)) throw fail('Account not found.', 404);
  return user;
}

async function deleteQuietly(key) {
  if (!key) return;
  try { await r2.deleteObject(key); } catch (error) { console.error('Profile photo cleanup failed:', error.message); }
}

async function upload(userId, file) {
  if (!file?.buffer?.length) throw fail('Choose a photo to upload.', 400);
  if (file.buffer.length > MAX_PROFILE_PHOTO_SIZE) throw fail('The photo must be 2 MB or smaller.', 400);
  const extension = detectImageType(file.buffer);
  if (!extension) throw fail('Upload a JPEG, PNG or WebP image.', 400);
  await activeUser(userId);
  const key = `profile-photos/${userId}/${crypto.randomUUID()}.${extension}`;
  await r2.uploadObject(file.buffer, key, contentTypes[extension]);
  let result;
  try { result = await model.replace(userId, key); }
  catch (error) { await deleteQuietly(key); throw error; }
  if (!result.found) { await deleteQuietly(key); throw fail('Account not found.', 404); }
  await deleteQuietly(result.previousKey);
  return { hasPhoto: true };
}

async function remove(userId) {
  await activeUser(userId);
  const result = await model.replace(userId, null);
  await deleteQuietly(result.previousKey);
  return { hasPhoto: false };
}

async function read(userId) {
  const user = await activeUser(userId);
  if (!user.profile_photo_key) throw fail('No profile photo.', 404);
  const object = await r2.getObjectByKey(user.profile_photo_key);
  if (!object.Body) throw fail('Profile photo unavailable.', 404);
  return { body: object.Body, contentType: contentTypeFor(user.profile_photo_key) };
}

module.exports = { MAX_PROFILE_PHOTO_SIZE, detectImageType, upload, remove, read };
