const router = require('express').Router();
const multer = require('multer');
const controller = require('../controllers/historicalImportController');
const { fail } = require('../validators/historicalImportValidation');
router.use(require('../middleware/authMiddleware'), require('../middleware/roleMiddleware')('administrator', 'admin', 'library_staff'));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024, files: 1 }, fileFilter(req, file, callback) {
  if (file.mimetype !== 'application/pdf' || !file.originalname.toLowerCase().endsWith('.pdf')) { try { fail('Only PDF files are allowed.'); } catch (error) { return callback(error); } }
  callback(null, true);
} });
router.get('/', controller.list);
const analysis = require('../controllers/historicalAnalysisController');
const { createSuggestionLimit } = require('../middleware/keywordSuggestionLimit');
router.post('/historical/extract-metadata', createSuggestionLimit('PDF extraction'), upload.single('pdf'), analysis.extract);
router.post('/historical/keyword-suggestions', createSuggestionLimit('keyword'), upload.single('pdf'), analysis.keywords);
router.get('/:id/details', controller.details);
router.get('/:id/qr', controller.previewQr);
router.post('/historical', controller.create);
router.patch('/historical/:id', controller.correct);
router.post('/historical/:id/complete', controller.complete);
router.get('/historical/:id/qr', controller.qr);
for (const kind of ['original', 'evidence']) {
  const selectKind = (req, res, next) => { req.params.kind = kind; next(); };
  router.get(`/historical/:id/${kind}`, selectKind, controller.file);
  router.post(`/historical/:id/${kind}`, selectKind, upload.single('pdf'), controller.upload);
}
module.exports = router;
