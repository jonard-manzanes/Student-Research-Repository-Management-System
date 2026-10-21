const express = require('express');
const authenticateToken = require('../middleware/authMiddleware');
const controller = require('../controllers/presenceController');
const router = express.Router();
router.use(authenticateToken);
router.post('/heartbeat', controller.heartbeat);
router.post('/offline', controller.offline);
router.get('/me', controller.status);
module.exports = router;
