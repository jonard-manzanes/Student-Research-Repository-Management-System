const router=require('express').Router();
const controller=require('../controllers/notificationController');
router.use(require('../middleware/authMiddleware'),require('../middleware/roleMiddleware')('student','adviser'));
router.get('/',controller.list);
router.post('/adviser-assignment-toast/claim',require('../middleware/roleMiddleware')('student'),controller.claimAssignmentToast);
router.patch('/:id/displayed',require('../middleware/roleMiddleware')('student'),controller.markDisplayed);
router.patch('/read-all',controller.markAll);
router.patch('/:id/read',controller.mark);
module.exports=router;
