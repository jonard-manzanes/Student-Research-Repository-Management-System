const pushTokenModel = require('../models/pushTokenModel');
const validation = require('../validators/pushTokenValidation');

async function register(req, res, next) {
  try {
    const { token, platform } = validation.register(req.body);
    await pushTokenModel.save(req.user.id, token, platform);
    return res.status(201).json({ success: true, data: { registered: true } });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    const removed = await pushTokenModel.remove(req.user.id, validation.token(req.body));
    return res.json({ success: true, data: { removed: removed > 0 } });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    return next(error);
  }
}

module.exports = { register, remove };
