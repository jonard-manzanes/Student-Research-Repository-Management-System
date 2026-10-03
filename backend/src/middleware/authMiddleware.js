const jwt = require("jsonwebtoken");

function authenticateToken(req, res, next) {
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

    req.user = { id: payload.id, email: payload.email, role: payload.role };
    return next();
  } catch {
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
}

module.exports = authenticateToken;
