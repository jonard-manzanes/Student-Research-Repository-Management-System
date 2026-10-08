const express = require("express");
const authenticateToken = require("../middleware/authMiddleware");
const {
  listManuscripts,
  getManuscript,
  getManuscriptPdf,
  approveManuscript,
  requestRevision,
} = require("../controllers/adviserReviewController");

const router = express.Router();

router.use(authenticateToken);
router.get("/manuscripts", listManuscripts);
router.get("/manuscripts/:id/file", getManuscriptPdf);
router.get("/manuscripts/:id", getManuscript);
router.post("/manuscripts/:id/approve", approveManuscript);
router.post("/manuscripts/:id/request-revision", requestRevision);

module.exports = router;
