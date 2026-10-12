const service = require("../services/revisionDeadlineService");
async function extend(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: "Invalid manuscript identifier." });
    const data = await service.extend(req.user.id, req.user.role, id, req.body);
    res.setHeader("Cache-Control", "private, no-store");
    return res.json({ success: true, message: "Revision deadline extended.", data });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return next(error);
  }
}
module.exports = { extend };
