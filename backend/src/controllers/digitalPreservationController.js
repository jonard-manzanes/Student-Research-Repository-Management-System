const service=require('../services/digitalPreservationService');
const {id}=require('../validators/historicalImportValidation');
function handle(operation){return async(req,res,next)=>{res.setHeader('Cache-Control','no-store');try{res.json({success:true,data:await operation(req)});}catch(error){next(error);}};}
exports.list=handle(req=>service.list(req.user.id));
exports.verify=handle(req=>service.verify(req.user.id,id(req.params.id)));
exports.archive=handle(req=>service.archive(req.user.id,id(req.params.id)));
exports.backup=handle(req=>service.backup(req.user.id));
