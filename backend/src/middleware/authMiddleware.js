const presence = require("../services/presenceService");
const jwt = require("jsonwebtoken");

const userModel = require("../models/userModel");
const { accountError } = require("../utils/accountStatus");

async function authenticateToken(req, res, next) {
  const authorization = req.get("authorization");
  const match = authorization && authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return res.status(401).json({ success: false, message: "Authentication token required" });
  }

  if (!process.env.JWT_SECRET) {
    console.error("Authentication failed: JWT_SECRET is not configured");
    return res.status(500).json({
      success: false,
      message: "An internal server error occurred"
    });
  }

  try {
    const payload = jwt.verify(match[1], process.env.JWT_SECRET);
    if (
      !payload ||
      typeof payload !== "object" ||
      payload.id === undefined ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string"
    ) {
      return res.status(401).json({ success: false, message: "Invalid or expired token" });
    }

    if (payload.exp !== undefined || payload.auto_logout === false) req.authSession = presence.identity(match[1], payload.exp, payload.auto_logout === false);
    // New login tokens have a unique jti and a stored session. Existing JWTs can
    // join presence through heartbeat without invalidating sessions at deployment.
    if (payload.jti && (!req.authSession || !await presence.valid(payload.id, req.authSession.tokenHash))) {
      return res.status(401).json({ success: false, message: "Your session is no longer active. Please sign in again." });
    }
    const user = await userModel.findSafeById(payload.id);
    if (!user || !Number(user.is_active)) return res.status(403).json({ success: false, message: "This account is inactive or unavailable" });
    if (!user.email_verified_at) return res.status(403).json({ success: false, code: "EMAIL_NOT_VERIFIED", message: "Verify your email before accessing the system." });
    const blocked = accountError(user);
    if (blocked) return res.status(403).json(blocked);
    const enrollmentBlocked = await require('../services/enrollmentEligibilityService').restriction(user);
    if (enrollmentBlocked) {
      if (req.authSession) await require('../models/presenceModel').offline(user.id,req.authSession.tokenHash,req.authSession.expiresAt);
      return res.status(401).json(enrollmentBlocked);
    }
    req.user = { id: payload.id, email: payload.email, role: payload.role };
    return next();
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    if (!["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(error.name)) return next(error);
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
}

module.exports = authenticateToken;
