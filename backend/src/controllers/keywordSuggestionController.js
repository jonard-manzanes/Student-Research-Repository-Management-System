const service = require('../services/keywordSuggestionService');
const { source } = require('../services/manuscriptSuggestionSourceService');

async function suggest(req, res, next) {
  try {
    const keywords = await service.suggest(await source(req.user.id, req.body, req.file));
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, data: { keywords } });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return next(error);
  }
}
module.exports = { suggest };
