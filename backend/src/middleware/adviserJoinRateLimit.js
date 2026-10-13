const db = require('../db/database');
const model = require('../models/adviserAssignmentModel');
module.exports = async function adviserJoinRateLimit(req, res, next) {
  try {
    await model.user(req.user.id, 'student', db);
    // Persist attempts separately so rejected/rolled-back joins still count. Shared across server instances.
    await db.execute(`INSERT INTO adviser_join_rate_limits(user_id,attempts,window_started_at) VALUES (?,1,UTC_TIMESTAMP())
      ON DUPLICATE KEY UPDATE attempts=IF(window_started_at<=UTC_TIMESTAMP()-INTERVAL 10 MINUTE,1,LEAST(attempts+1,100000)),
      window_started_at=IF(window_started_at<=UTC_TIMESTAMP()-INTERVAL 10 MINUTE,UTC_TIMESTAMP(),window_started_at)`, [req.user.id]);
    const [rows] = await db.execute('SELECT attempts FROM adviser_join_rate_limits WHERE user_id=?', [req.user.id]);
    if (rows[0].attempts > 10) {
      res.set('Retry-After', '600');
      return res.status(429).json({ success: false, message: 'Too many join code attempts. Try again in 10 minutes.' });
    }
    next();
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    next(error);
  }
};
