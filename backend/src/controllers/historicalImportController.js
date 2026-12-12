const model = require('../models/historicalImportModel');
const service = require('../services/historicalImportService');
const { id } = require('../validators/historicalImportValidation');
function handle(operation, status = 200) {
  return async (req, res, next) => {
    try { res.setHeader('Cache-Control', 'no-store'); const data = await operation(req, res); if (!res.headersSent) res.status(status).json({ success: true, data }); }
    catch (error) { if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message }); next(error); }
  };
}
exports.list = handle(req => model.transaction(req.user.id, connection => model.list(connection)));
exports.details = handle(req => model.transaction(req.user.id, connection => model.details(connection, id(req.params.id))));
exports.create = handle(req => service.create(req.user.id, req.body), 201);
exports.correct = handle(req => service.correct(req.user.id, id(req.params.id), req.body));
exports.upload = handle(req => service.upload(req.user.id, id(req.params.id), req.file, req.params.kind === 'evidence'));
exports.complete = handle(req => service.complete(req.user.id, id(req.params.id)));
exports.publicRecords = handle(() => service.publicRecords());
exports.file = handle(async (req, res) => {
  let file = await model.transaction(req.user.id, async connection => {
    const recordId = id(req.params.id);
    await model.detail(connection, recordId);
    const [rows] = req.params.kind === 'evidence'
      ? await connection.execute('SELECT evidence_file_name AS file_name,evidence_file_url AS file_url FROM historical_imports WHERE manuscript_id=?', [recordId])
      : await connection.execute('SELECT v.id,v.file_name,v.file_url FROM manuscript_versions v JOIN manuscripts m ON m.id=v.manuscript_id WHERE m.id=? AND v.version_number=m.current_version', [recordId]);
    if (!rows[0]?.file_url) require('../validators/historicalImportValidation').fail('PDF not uploaded.', 404);
    return rows[0];
  });
  if (file.id) file = await require('../services/approvedPdfService').select(file);
  const object = await require('../services/approvedPdfService').open(file);
  if (!object.Body) require('../validators/historicalImportValidation').fail('PDF unavailable.', 404);
  res.type('application/pdf').setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(file.file_name));
  object.Body.on('error', error => res.destroy(error)); res.flushHeaders(); object.Body.pipe(res);
});
