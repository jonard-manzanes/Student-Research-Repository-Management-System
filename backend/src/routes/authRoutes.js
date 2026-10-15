const express = require("express");
const authController = require("../controllers/authController");
const authenticateToken = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/academic-options", authController.academicOptions);
router.patch("/me/academic", authenticateToken, authController.updateAcademicProfile);

router.post("/register", authController.register);
router.post("/login", authController.login);
router.get("/me", authenticateToken, authController.currentUser);

module.exports = router;
