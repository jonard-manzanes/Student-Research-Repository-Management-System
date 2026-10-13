const express = require('express');
const db = require('../db/database');
const authenticateToken = require('../middleware/authMiddleware');

const router = express.Router();

// Signed-in clients ping every minute; a user counts as online for ONLINE_WINDOW_MINUTES (adviserAssignmentModel) after the last ping.
router.post('/heartbeat', authenticateToken, async (req, res, next) => {
  try {
    await db.execute('UPDATE users SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ? AND is_active = 1', [req.user.id]);
    return res.json({ success: true, data: { online: true } });
  } catch (error) { return next(error); }
});

// Explicit sign-out: offline immediately instead of waiting for the window to lapse.
router.post('/offline', authenticateToken, async (req, res, next) => {
  try {
    await db.execute('UPDATE users SET last_seen_at = NULL WHERE id = ?', [req.user.id]);
    return res.json({ success: true, data: { online: false } });
  } catch (error) { return next(error); }
});

module.exports = router;
