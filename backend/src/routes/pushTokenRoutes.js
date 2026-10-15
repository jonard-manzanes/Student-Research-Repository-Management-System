const router = require('express').Router();
const controller = require('../controllers/pushTokenController');

// Mobile app accounts register the device that should receive push alerts.
router.use(require('../middleware/authMiddleware'), require('../middleware/roleMiddleware')('student', 'adviser', 'department_head'));
router.post('/', controller.register);
router.delete('/', controller.remove);

module.exports = router;
