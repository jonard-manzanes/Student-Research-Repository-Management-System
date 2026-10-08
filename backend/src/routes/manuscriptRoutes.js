const express = require("express");
const multer = require("multer");
const authenticateToken = require("../middleware/authMiddleware");
const {
  getSubmissionOptions,
  createManuscript,
  saveDraft,
} = require("../controllers/manuscriptController");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024,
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
router.post("/drafts", authenticateToken, upload.single("pdf"), saveDraft);
router.post("/", authenticateToken, upload.single("pdf"), createManuscript);

module.exports = router;
