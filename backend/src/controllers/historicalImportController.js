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
exports.previewQr = handle(req => model.transaction(req.user.id, async connection => {
  const record = await model.detail(connection, id(req.params.id));
  let rows;
  if (record.source_type === 'historical_import' && ['archived', 'repository_verified'].includes(record.status)) {
    [rows] = await connection.execute('SELECT qr_svg FROM historical_imports WHERE manuscript_id=?', [record.id]);
  } else if (record.source_type === 'student_submission' && record.repository_eligible && record.student_qr_eligible) {
    [rows] = await connection.execute(`SELECT q.qr_svg FROM manuscript_versions v
      JOIN manuscript_verifications q ON q.manuscript_version_id=v.id
      JOIN manuscripts m ON m.id=v.manuscript_id
      WHERE m.id=? AND v.version_number=m.current_version`, [record.id]);
  }
  if (!rows?.[0]?.qr_svg?.trim()) require('../validators/historicalImportValidation').fail('QR code not available for this record.', 404);
  return { qr_svg: rows[0].qr_svg };
}));
exports.create = handle(req => service.create(req.user.id, req.body), 201);
exports.correct = handle(req => service.correct(req.user.id, id(req.params.id), req.body));
exports.upload = handle(req => service.upload(req.user.id, id(req.params.id), req.file, req.params.kind === 'evidence'));
exports.complete = handle(req => service.complete(req.user.id, id(req.params.id)));
exports.publicVerification = handle(req => service.publicVerification(req.params.code));
exports.publicRecords = handle(() => service.publicRecords());
exports.qr = handle(async (req, res) => {
  const svg = await model.transaction(req.user.id, async connection => {
    const [rows] = await connection.execute("SELECT h.qr_svg FROM historical_imports h JOIN manuscripts m ON m.id=h.manuscript_id WHERE h.manuscript_id=? AND m.status IN ('archived','repository_verified')", [id(req.params.id)]);
    if (!rows[0]?.qr_svg) require('../validators/historicalImportValidation').fail('No active repository QR code.', 404);
    return rows[0].qr_svg;
  });
  res.type('image/svg+xml').send(svg);
});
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
