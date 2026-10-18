const router = require('express').Router();
const controller = require('../controllers/similarityController');
router.use(require('../middleware/authMiddleware'), require('../middleware/roleMiddleware')('student', 'adviser', 'department_head', 'admin', 'administrator'));
router.get('/manuscripts/:id', controller.report);
router.post('/manuscripts/:id', require('../middleware/keywordSuggestionLimit').createSuggestionLimit('internal similarity'), controller.report);
router.get('/failures', controller.admin);
router.post('/cache/cleanup', require('../middleware/keywordSuggestionLimit').createSuggestionLimit('similarity cache maintenance'), controller.admin);
module.exports = router;
