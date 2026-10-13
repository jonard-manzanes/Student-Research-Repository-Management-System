const router=require('express').Router();
const controller=require('../controllers/notificationController');
router.use(require('../middleware/authMiddleware'),require('../middleware/roleMiddleware')('student','adviser'));
router.get('/',controller.list);
router.patch('/read-all',controller.markAll);
router.patch('/:id/read',controller.mark);
module.exports=router;
