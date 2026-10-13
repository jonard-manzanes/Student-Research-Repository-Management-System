const service = require('../services/profilePhotoService');

function handleError(error, res, next) {
  if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
  return next(error);
}

async function show(req, res, next) {
  try {
    const photo = await service.read(req.user.id);
    res.setHeader('Content-Type', photo.contentType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    photo.body.on('error', error => { if (res.headersSent) res.destroy(error); else next(error); });
    return photo.body.pipe(res);
  } catch (error) { return handleError(error, res, next); }
}

async function update(req, res, next) {
  try { return res.json({ success: true, message: 'Profile photo updated.', data: await service.upload(req.user.id, req.file) }); }
  catch (error) { return handleError(error, res, next); }
}

async function destroy(req, res, next) {
  try { return res.json({ success: true, message: 'Profile photo removed.', data: await service.remove(req.user.id) }); }
  catch (error) { return handleError(error, res, next); }
}

module.exports = { show, update, destroy };
