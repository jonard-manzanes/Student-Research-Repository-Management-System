const express = require("express");
const cors = require("cors");
const multer = require("multer");
require("dotenv").config();

const db = require("./db/database");
const authRoutes = require("./routes/authRoutes");
const manuscriptRoutes = require("./routes/manuscriptRoutes");
const adviserReviewRoutes = require("./routes/adviserReviewRoutes");

const app = express();

app.use(cors());
app.use('/api/head/enrollment', express.json({ limit: '4mb' }));
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/manuscripts", manuscriptRoutes);
app.use('/api/grammar', require('./routes/grammarRoutes'));
app.use('/api/similarity', require('./routes/similarityRoutes'));
app.use("/api/adviser", adviserReviewRoutes);
app.use("/api/head/enrollment", require("./routes/enrollmentRoutes"));
app.use("/api/head", require("./routes/headWorkspaceRoutes"));
app.use("/api/notifications", require("./routes/notificationRoutes"));
app.use("/api/student/repository", require("./routes/studentRepositoryRoutes"));
app.use("/api/public/repository", require("./routes/publicRepositoryRoutes"));
app.use("/api/adviser-assignments", require("./routes/adviserAssignmentRoutes"));
app.use("/api/profile/photo", require("./routes/profilePhotoRoutes"));
app.use("/api/presence", require("./routes/presenceRoutes"));
app.use("/api/push-tokens", require("./routes/pushTokenRoutes"));
app.use("/api/admin/repository", require("./routes/historicalImportRoutes"));
app.use("/api/admin", require("./routes/adminDashboardRoutes"));
app.get('/api/repository/verify/:code', require('./controllers/publicVerificationController').verify);
app.get('/api/repository/historical', require('./controllers/historicalImportController').publicRecords);

app.use(require('./middleware/clientDisconnectHandler'));
app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ success: false, message: "The PDF must be 50 MB or smaller." });
    }

    if (error.code === "LIMIT_UNEXPECTED_FILE") {
      return res.status(400).json({ success: false, message: "Only one PDF file may be uploaded." });
    }

    return res.status(400).json({ success: false, message: error.message || "File upload failed." });
  }

  if (error && error.message === "Only PDF files are allowed.") {
    return res.status(400).json({ success: false, message: error.message });
  }

  if (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error("Unhandled server error:", error);
    return res.status(500).json({ success: false, message: "An internal server error occurred" });
  }

  return next();
});

app.get("/", (req, res) => {
  res.json({
    message: "Backend API is running"
  });
});

app.get("/api/test-db", async (req, res) => {
  try {
    const [rows] = await db.query("SELECT 1 AS result");

    res.json({
      success: true,
      data: rows
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Database connection failed"
    });
  }
});

const PORT = process.env.PORT || 5000;

// Repository queries depend on this additive migration. Never serve requests
// against a partially initialized schema on an existing installation.
require('../scripts/migratePresence')().then(() => require('../scripts/migrateAdviserAccounts')()).then(() => require('../scripts/migrateStudentNumber')()).then(() => require('../scripts/migrateMiddleInitial')()).then(() => require('../scripts/migrateAdviserAssignments')()).then(() => require('../scripts/migrateLibraryStaff')()).then(() => require('../scripts/migrateHistoricalImports')()).then(() => require('../scripts/migrateManuscriptVerifications')()).then(() => require('../scripts/migrateApprovalJobs')()).then(() => require('../scripts/migrateDuplicateManuscripts')()).then(() => require('../scripts/migrateManuscriptAuthors')()).then(() => require('../scripts/migratePushNotifications')()).then(() => require('../scripts/migrateDigitalPreservation')()).then(() => require('../scripts/migrateGrammarIgnores')()).then(() => require('../scripts/migrateGrammarCache')()).then(() => require('../scripts/migrateSimilarity')()).then(() => require('../scripts/migratePasswordResets')()).then(() => require('../scripts/migrateEmailVerification')()).then(() => require('../scripts/migrateLoginCodes')()).then(() => require('../scripts/migrateEnrollment')()).then(() => {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
  // Delivers new notifications to signed-in phones (mobile app push).
  require('./services/pushNotificationService').start();
  require('./services/presenceService').startCleanup();
  require('./services/enrollmentNotificationService').start();
  require('./services/similarityService').startWorker();
  require('./services/approvalJobService').start();
}).catch(error => {
  console.error('Application schema initialization failed:', error.code || error.message);
  process.exitCode = 1;
  db.end();
});
