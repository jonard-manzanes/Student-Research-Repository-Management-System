const { notModified } = require('../services/pdfPreviewCacheService');
const service = require('../services/studentManuscriptService');
const model = require('../models/studentManuscriptModel');
const { parseListQuery, positiveInteger } = require('../validators/studentManuscriptValidation');

function handleError(error, res, next) {
  if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
  return next(error);
}
async function list(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    const data = await service.list(req.user.id, parseListQuery(req.query));
    return res.json({ success: true, data });
  } catch (error) { return handleError(error, res, next); }
}
async function dashboard(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, data: await service.dashboard(req.user.id) });
  }
  catch (error) { return handleError(error, res, next); }
}
async function detail(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    const id = positiveInteger(req.params.id, 'manuscript identifier');
    return res.json({ success: true, data: await service.detail(req.user.id, id) });
  } catch (error) { return handleError(error, res, next); }
}
async function file(req, res, next) {
  try {
    const id = positiveInteger(req.params.id, 'manuscript identifier');
    await model.assertActiveStudent(req.user.id);
    let version = await model.currentPdf(req.user.id, id);
    if (!version) return res.status(404).json({ success: false, message: 'Manuscript PDF not found.' });
    version = await require('../services/approvedPdfService').select(version);
    if (notModified(req, res, version)) return;
    const object = await require('../services/approvedPdfService').open(version);
    if (!object.Body) return res.status(404).json({ success: false, message: 'Manuscript PDF unavailable.' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(version.file_name));
    res.setHeader('Cache-Control', 'private, no-store');
    object.Body.on('error', error => {
      if (res.headersSent) res.destroy(error);
      else next(error);
    });
    return object.Body.pipe(res);
  } catch (error) { return handleError(error, res, next); }
}
async function verification(req, res, next) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const id = positiveInteger(req.params.id, 'manuscript identifier');
    return res.json({ success: true, data: await service.verification(req.user.id, id) });
  } catch (error) { return handleError(error, res, next); }
}
module.exports = { list, dashboard, detail, file, verification };
