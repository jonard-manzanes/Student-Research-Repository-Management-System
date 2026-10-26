const crypto = require('node:crypto');
const db = require('../db/database');
const model = require('../models/adviserAssignmentModel');
const transaction = require('./adviserAssignmentTransaction');
const { fail, expiration } = require('../validators/adviserAssignmentValidation');
const hash = code => crypto.createHash('sha256').update(code).digest('hex');
function key() {
  const secret = process.env.ADVISER_CODE_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error('Join code encryption is not configured');
  return crypto.createHash('sha256').update('rrms-adviser-join-code-v1\0' + secret).digest();
}
function encrypt(code) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const text = Buffer.concat([cipher.update(code, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), text]).toString('base64');
}
function decrypt(value) {
  const packed = Buffer.from(value, 'base64'), decipher = crypto.createDecipheriv('aes-256-gcm', key(), packed.subarray(0, 12));
  decipher.setAuthTag(packed.subarray(12, 28));
  return Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]).toString('utf8');
}
async function current(adviserId, connection = db) {
  await model.user(adviserId, 'adviser', connection);
  const [rows] = await connection.execute(`SELECT id,encrypted_code,DATE_FORMAT(expires_at,'%Y-%m-%dT%H:%i:%sZ') AS expires_at FROM adviser_join_codes
    WHERE adviser_id=? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>UTC_TIMESTAMP())`, [adviserId]);
  return rows[0] ? { id: rows[0].id, code: decrypt(rows[0].encrypted_code), expires_at: rows[0].expires_at } : null;
}
async function generate(adviserId, body = {}, regenerate = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Invalid join code options.');
  const expires = expiration(body.expiresOn);
  return transaction(async connection => {
    const adviser = await model.user(adviserId, 'adviser', connection, true);
    if (!adviser.department_id) fail('Your department must be assigned before generating a code.');
    const [existing] = await connection.execute('SELECT id FROM adviser_join_codes WHERE adviser_id=? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>UTC_TIMESTAMP())', [adviserId]);
    if (existing.length && !regenerate) fail('An active join code already exists. Use Regenerate to replace it.', 409);
    await connection.execute('UPDATE adviser_join_codes SET revoked_at=UTC_TIMESTAMP() WHERE adviser_id=? AND revoked_at IS NULL', [adviserId]);
    let code, result;
    for (let attempt = 0; attempt < 10; attempt++) {
      code = Array.from({ length: 6 }, () => '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'[crypto.randomInt(36)]).join('');
      try {
        [result] = await connection.execute('INSERT INTO adviser_join_codes(adviser_id,code_hash,encrypted_code,expires_at) VALUES (?,?,?,?)', [adviserId, hash(code), encrypt(code), expires]);
        break;
      } catch (error) {
        if (error.code !== 'ER_DUP_ENTRY' || attempt === 9) throw error;
      }
    }
    await model.log(connection, adviserId, regenerate ? 'adviser_code_regenerated' : 'adviser_code_generated', 'Adviser join code changed.');
    return { id: result.insertId, code, expires_at: expires ? expires.replace(' ', 'T') + 'Z' : null };
  });
}
async function revoke(adviserId) {
  return transaction(async connection => {
    await model.user(adviserId, 'adviser', connection, true);
    const [result] = await connection.execute('UPDATE adviser_join_codes SET revoked_at=UTC_TIMESTAMP() WHERE adviser_id=? AND revoked_at IS NULL', [adviserId]);
    if (result.affectedRows) await model.log(connection, adviserId, 'adviser_code_revoked', 'Adviser join code revoked.');
    return { revoked: Boolean(result.affectedRows) };
  });
}
module.exports = { current, generate, revoke, hash };
