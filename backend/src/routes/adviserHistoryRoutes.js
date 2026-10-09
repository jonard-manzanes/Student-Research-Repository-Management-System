const router = require('express').Router();
const requireRoles = require('../middleware/roleMiddleware');
const controller = require('../controllers/adviserHistoryController');

// Bearer authentication is supplied by the parent adviser router.
router.use(requireRoles('adviser'));
router.get('/', controller.list);
router.get('/:id/file', controller.pdf);
router.get('/:id', controller.detail);
module.exports = router;
