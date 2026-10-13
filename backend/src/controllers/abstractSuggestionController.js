const { source } = require('../services/manuscriptSuggestionSourceService');
const service = require('../services/abstractSuggestionService');

async function suggest(req, res, next) {
  try {
    const data = await service.suggest(await source(req.user.id, req.body, req.file));
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, data });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return next(error);
  }
}
module.exports = { suggest };
