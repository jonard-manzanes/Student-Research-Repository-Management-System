const service = require('../services/publicVerificationService');

exports.verify = async (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    res.json({ success: true, data: await service.verify(req.params.code) });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    next(error);
  }
};
