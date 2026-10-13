const db = require('../db/database');

async function find(userId, connection = db, lock = false) {
  const [rows] = await connection.execute(`SELECT id, is_active, profile_photo_key, profile_photo_updated_at FROM users WHERE id = ? LIMIT 1${lock ? ' FOR UPDATE' : ''}`, [userId]);
  return rows[0] || null;
}

// Swaps the stored key atomically and returns the key it replaced so the caller can delete that object.
async function replace(userId, objectKey) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const user = await find(userId, connection, true);
    if (!user) { await connection.rollback(); return { found: false, previousKey: null }; }
    await connection.execute('UPDATE users SET profile_photo_key = ?, profile_photo_updated_at = IF(? IS NULL, NULL, CURRENT_TIMESTAMP) WHERE id = ?', [objectKey, objectKey, userId]);
    await connection.commit();
    return { found: true, previousKey: user.profile_photo_key };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { find, replace };
