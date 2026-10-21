const service = require('../services/presenceService');

function handle(operation) {
  return async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'private, no-store');
      if (!req.authSession) return res.status(401).json({ success: false, message: 'Please sign in again to enable session presence.' });
      return res.json({ success: true, data: await operation(req.user.id, req.authSession) });
    } catch (error) { return next(error); }
  };
}

exports.heartbeat = handle(service.heartbeat);
exports.offline = handle(service.offline);
exports.status = handle(userId => service.status(userId));
