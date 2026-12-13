const express = require("express");
const authenticateToken = require("../middleware/authMiddleware");
const {
  getAdvisees,
  getDashboard,
  listManuscripts,
  getManuscript,
  getManuscriptPdf,
  approveManuscript,
  requestRevision,
} = require("../controllers/adviserReviewController");

const router = express.Router();

router.use(authenticateToken);
router.use("/reviews", require("./adviserHistoryRoutes"));
router.get("/dashboard", getDashboard);
router.get("/advisees", getAdvisees);
router.get("/manuscripts", listManuscripts);
router.get("/manuscripts/:id/file", getManuscriptPdf);
router.get("/manuscripts/:id", getManuscript);
router.get("/manuscripts/:id/analysis", require("../middleware/roleMiddleware")("adviser"), require("../controllers/manuscriptAnalysisController").status);
router.post("/manuscripts/:id/analysis", require("../middleware/roleMiddleware")("adviser"), require("../controllers/manuscriptAnalysisController").enqueue);
router.post("/manuscripts/:id/approve", approveManuscript);
router.post("/manuscripts/:id/request-revision", requestRevision);
router.post("/manuscripts/:id/extend-deadline", require("../middleware/roleMiddleware")("adviser"), require("../controllers/revisionDeadlineController").extend);

module.exports = router;
