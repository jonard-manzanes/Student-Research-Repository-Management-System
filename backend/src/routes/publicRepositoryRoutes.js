const router = require('express').Router();
router.get('/', require('../controllers/publicRepositoryController').catalog);
module.exports = router;
