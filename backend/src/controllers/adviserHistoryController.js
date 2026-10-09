const service = require('../services/adviserHistoryService');
const { parseHistoryQuery } = require('../validators/adviserHistoryValidation');
const { positiveInteger } = require('../validators/studentManuscriptValidation');
const { getPdfObject } = require('../services/r2Service');

function fail(error, res, next) {
  if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
  return next(error);
}
async function list(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, data: await service.list(req.user.id, parseHistoryQuery(req.query)) });
  } catch (error) { return fail(error, res, next); }
}
async function detail(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, data: await service.record(req.user.id, positiveInteger(req.params.id, 'review identifier')) });
  } catch (error) { return fail(error, res, next); }
}
async function pdf(req, res, next) {
  try {
    const version = await service.record(req.user.id, positiveInteger(req.params.id, 'review identifier'), true);
    const object = await getPdfObject(version.file_url);
    if (!object.Body) return res.status(404).json({ success: false, message: 'Reviewed PDF unavailable.' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(version.file_name));
    object.Body.on('error', error => res.headersSent ? res.destroy(error) : next(error));
    return object.Body.pipe(res);
  } catch (error) { return fail(error, res, next); }
}
module.exports = { list, detail, pdf };
