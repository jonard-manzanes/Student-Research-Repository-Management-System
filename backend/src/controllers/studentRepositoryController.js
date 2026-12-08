const { notModified } = require('../services/pdfPreviewCacheService');
const service = require('../services/studentRepositoryService');
const validation = require('../validators/studentRepositoryValidation');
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
exports.detail = handle(async req => {
  const id=validation.id(req.params.id),data=await service.detail(req.user.id,id);
  if(req.method==='GET')await require('../services/repositoryUsageService').record(req.user.id,id,'repository_view');
  return data;
});
exports.file = handle(async (req,res) => {
  let file = await service.file(req.user.id,validation.id(req.params.id));
  file = await require('../services/approvedPdfService').select(file);
  if (notModified(req, res, file)) return;
  const object = await require('../services/approvedPdfService').open(file);
  if (!object.Body) { const error = new Error('The repository PDF is unavailable.'); error.statusCode=404; throw error; }
  res.setHeader('Content-Type','application/pdf');
  res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''" + encodeURIComponent(file.file_name || 'research.pdf'));
  object.Body.on('error',error => res.destroy(error));
  require('../services/repositoryUsageService').trackDownload(req,res,validation.id(req.params.id));
  res.flushHeaders();
  object.Body.pipe(res);
});
