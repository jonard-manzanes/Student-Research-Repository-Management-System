const service = require("../services/manuscriptRevisionService");
const { validate } = require("../validators/manuscriptRevisionValidation");

async function resubmit(req, res, next) {
  try {
    const input = validate(req);
    const data = await service.resubmit(req.user.id, input.manuscriptId, input, req.file);
    return res.status(201).json({ success: true, message: "Revision submitted successfully.", data });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return next(error);
  }
}
module.exports = { resubmit };
