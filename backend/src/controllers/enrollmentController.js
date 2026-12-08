const management = require('../services/enrollmentManagementService');
const imports = require('../services/enrollmentImportService');
const handle = fn => async(req,res,next) => { try { res.json({ success:true,data:await fn(req) }); } catch(error) { next(error); } };
exports.list = handle(req => management.list(req.user.id,req.query));
exports.preview = handle(async req => { await management.headScope(req.user.id); return imports.preview(req.file); });
exports.importBatch = handle(req => management.importBatch(req.user.id,req.body));
exports.add = handle(req => management.addStudent(req.user.id,req.body));
exports.edit = handle(req => management.editRecord(req.user.id,req.params.id,req.body));
exports.batch = handle(req => management.editBatch(req.user.id,req.params.id,req.body));
exports.restrict = handle(req => management.restrictStudent(req.user.id,req.params.id,req.body));
exports.enforce = handle(req => management.enforcement(req.user.id,req.body));
exports.template = async(req,res,next) => {
  try {
    await management.headScope(req.user.id);
    res.set('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.set('Content-Disposition','attachment; filename="enrollment-template.xlsx"');
    res.send(Buffer.from(await imports.template()));
  } catch(error) { next(error); }
};
