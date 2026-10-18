const service = require('../services/adviserAbstractSummaryService');
const { failure } = require('../services/pdfTextService');

function handler(operation) {
  return async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) throw failure('Invalid manuscript identifier.', 400);
      const data = await operation(req.user.id, id);
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ success: true, data });
    } catch (error) { return next(error); }
  };
}
module.exports = {
  summarize: handler((userId, id) => service.summarize(userId, id)),
  summarizeForHead: handler((userId, id) => service.summarizeForHead(userId, id)),
};
