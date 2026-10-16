const router = require('express').Router();
router.use(require('../middleware/authMiddleware'), require('../middleware/roleMiddleware')('student', 'adviser', 'department_head'));
const controller = require('../controllers/grammarController');
router.get('/manuscripts/:id', controller.handle);
router.post('/manuscripts/:id', require('../middleware/keywordSuggestionLimit').createSuggestionLimit('grammar check'), controller.handle);
router.post('/manuscripts/:id/ignores', controller.ignore);
router.delete('/manuscripts/:id/ignores/:preferenceId', controller.ignore);
module.exports = router;
