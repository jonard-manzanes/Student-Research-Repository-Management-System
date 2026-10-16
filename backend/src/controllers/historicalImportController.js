const model = require('../models/historicalImportModel');
const service = require('../services/historicalImportService');
const { id } = require('../validators/historicalImportValidation');
const { getPdfObject } = require('../services/r2Service');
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
exports.verify = handle(req => service.verify(req.user.id, id(req.params.id), req.body));
exports.publicVerification = handle(req => service.publicVerification(req.params.code));
exports.publicRecords = handle(() => service.publicRecords());
exports.qr = handle(async (req, res) => {
  const svg = await model.transaction(req.user.id, async connection => {
    const [rows] = await connection.execute("SELECT qr_svg FROM historical_imports WHERE manuscript_id=? AND verification_status='verified' AND publication_authorized=1 AND published_at IS NOT NULL", [id(req.params.id)]);
    if (!rows[0]?.qr_svg) require('../validators/historicalImportValidation').fail('No active repository QR code.', 404);
    return rows[0].qr_svg;
  });
  res.type('image/svg+xml').send(svg);
});
exports.file = handle(async (req, res) => {
  const file = await model.transaction(req.user.id, async connection => {
    const recordId = id(req.params.id);
    await model.detail(connection, recordId);
    const [rows] = req.params.kind === 'evidence'
      ? await connection.execute('SELECT evidence_file_name AS file_name,evidence_file_url AS file_url FROM historical_imports WHERE manuscript_id=?', [recordId])
      : await connection.execute('SELECT file_name,file_url FROM manuscript_versions WHERE manuscript_id=? AND version_number=1', [recordId]);
    if (!rows[0]?.file_url) require('../validators/historicalImportValidation').fail('PDF not uploaded.', 404);
    return rows[0];
  });
  const object = await getPdfObject(file.file_url);
  if (!object.Body) require('../validators/historicalImportValidation').fail('PDF unavailable.', 404);
  res.type('application/pdf').setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(file.file_name));
  object.Body.on('error', error => res.destroy(error)); res.flushHeaders(); object.Body.pipe(res);
});
