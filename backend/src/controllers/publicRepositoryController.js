const service = require('../services/publicRepositoryService');

exports.catalog = async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, data: await service.catalog() });
  } catch (error) { next(error); }
};
