const express = require("express");
const authController = require("../controllers/authController");
const authenticateToken = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/academic-options", authController.academicOptions);
router.patch("/me/academic", authenticateToken, authController.updateAcademicProfile);
router.patch("/me/password", authenticateToken, authController.changePassword);
router.patch("/me", authenticateToken, authController.updateAccountInfo);

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/login/code", authController.requestLoginCode);
router.post("/login/verify-code", authController.verifyLoginCode);
router.post("/forgot-password", authController.forgotPassword);
router.post("/reset-password", authController.resetPassword);
router.post("/forgot-password/code", authController.forgotPasswordCode);
router.post("/reset-password/code", authController.resetPasswordCode);
router.post("/verify-email", authController.verifyEmail);
router.post("/resend-verification", authController.resendVerification);
router.get("/me", authenticateToken, authController.currentUser);

module.exports = router;
