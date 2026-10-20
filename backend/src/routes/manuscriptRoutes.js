const express = require("express");
const multer = require("multer");
const authenticateToken = require("../middleware/authMiddleware");
const requireRoles = require("../middleware/roleMiddleware");
const studentController = require("../controllers/studentManuscriptController");
const {
  getSubmissionOptions,
  createManuscript,
  saveDraft,
  deleteDraft,
} = require("../controllers/manuscriptController");

const revisionController = require("../controllers/manuscriptRevisionController");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf")) {
      cb(null, true);
      return;
    }

    cb(new Error("Only PDF files are allowed."));
  },
});

router.get("/options", authenticateToken, getSubmissionOptions);
router.get('/extract-metadata/jobs/:jobId', authenticateToken, requireRoles('student'), require('../controllers/pdfMetadataController').status);
router.post("/extract-metadata", authenticateToken, requireRoles("student"), require("../middleware/keywordSuggestionLimit").createSuggestionLimit("PDF extraction"), upload.single("pdf"), require("../controllers/pdfMetadataController").extract);
router.post("/keyword-suggestions", authenticateToken, requireRoles("student"), require("../middleware/keywordSuggestionLimit"), upload.single("pdf"), require("../controllers/keywordSuggestionController").suggest);
router.post("/abstract-suggestions", authenticateToken, requireRoles("student"), require("../middleware/keywordSuggestionLimit").createSuggestionLimit("summary"), upload.single("pdf"), require("../controllers/abstractSuggestionController").suggest);
router.get("/dashboard", authenticateToken, requireRoles("student"), studentController.dashboard);
router.get("/", authenticateToken, requireRoles("student"), studentController.list);
router.get("/:id/file", authenticateToken, requireRoles("student"), studentController.file);
router.get("/:id/qr", authenticateToken, requireRoles("student"), studentController.verification);
router.get("/:id", authenticateToken, requireRoles("student"), studentController.detail);
router.post("/:id/revisions", authenticateToken, requireRoles("student"), upload.single("pdf"), revisionController.resubmit);
router.post("/drafts", authenticateToken, upload.single("pdf"), saveDraft);
router.delete("/drafts/:id", authenticateToken, requireRoles("student"), deleteDraft);
router.post("/", authenticateToken, upload.single("pdf"), createManuscript);

module.exports = router;
