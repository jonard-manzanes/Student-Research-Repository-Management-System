const service = require('../services/studentRepositoryService');
const validation = require('../validators/studentRepositoryValidation');
const { getPdfObject } = require('../services/r2Service');
function handle(operation) {
  return async (req,res,next) => {
    try {
      res.setHeader('Cache-Control','private, no-store');
      const data = await operation(req,res);
      if (!res.headersSent) res.json({ success:true,data });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ success:false,message:error.message });
      next(error);
    }
  };
}
exports.list = handle(req => service.list(req.user.id,validation.list(req.query)));
exports.detail = handle(req => service.detail(req.user.id,validation.id(req.params.id)));
exports.file = handle(async (req,res) => {
  const file = await service.file(req.user.id,validation.id(req.params.id));
  const object = await getPdfObject(file.file_url);
  if (!object.Body) { const error = new Error('The repository PDF is unavailable.'); error.statusCode=404; throw error; }
  res.setHeader('Content-Type','application/pdf');
  res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''" + encodeURIComponent(file.file_name || 'research.pdf'));
  object.Body.on('error',error => res.destroy(error));
  res.flushHeaders();
  object.Body.pipe(res);
});
