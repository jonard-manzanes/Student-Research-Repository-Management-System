const { notModified } = require('../services/pdfPreviewCacheService');
const service=require("../services/headWorkspaceService");
const review=require("../models/headReviewModel");
const validation=require("../validators/headWorkspaceValidation");
const exportsService=require("../services/headReportExportService");
function handle(operation){return async(req,res,next)=>{
  try{
    res.setHeader("Cache-Control","private, no-store");
    const data=await operation(req,res);
    if(!res.headersSent)return res.json({success:true,data});
  }catch(error){
    if(error.statusCode)return res.status(error.statusCode).json({success:false,message:error.message});
    return next(error);
  }
};}
const reportService=require('../services/headReportService');
function reportOptions(req){return require('../validators/headReportValidation').parse(req.query);}
const adviserAccounts = require("../services/adviserAccountService");
exports.adviserRequests=handle(req=>adviserAccounts.list(req.user.id));
exports.approveAdviser=handle(req=>adviserAccounts.act(req.user.id,validation.id(req.params.id),"approve"));
exports.rejectAdviser=handle(req=>adviserAccounts.act(req.user.id,validation.id(req.params.id),"reject",req.body?.reason));
exports.removeAdviser=handle(req=>adviserAccounts.act(req.user.id,validation.id(req.params.id),"remove"));
exports.adviserPhoto=handle(async(req,res)=>{
  const photo=await service.adviserPhoto(req.user.id,validation.id(req.params.id));
  res.setHeader("Content-Type",photo.contentType);
  res.setHeader("X-Content-Type-Options","nosniff");
  photo.body.on("error",error=>res.destroy(error));
  // Mark headers sent before returning so the JSON wrapper cannot write to the stream.
  res.flushHeaders();
  photo.body.pipe(res);
});
exports.profile=handle(req=>service.profile(req.user.id));
exports.dashboard=handle(req=>service.dashboard(req.user.id));
exports.list=handle(req=>service.list(req.user.id,validation.list(req.query)));
exports.repository=handle(req=>service.list(req.user.id,validation.list(req.query,true),true));
exports.detail=handle(req=>service.detail(req.user.id,validation.id(req.params.id)));
exports.researchDetail=handle(async req=>{
  const id=validation.id(req.params.id),data=await service.detail(req.user.id,id,true);
  if(req.method==='GET')await require('../services/repositoryUsageService').record(req.user.id,id,'repository_view');
  return data;
});
exports.analytics=handle(req=>service.analytics(req.user.id,validation.filters(req.query)));
exports.setDomain=handle(req=>service.setDomain(req.user.id,validation.id(req.params.id),validation.domain(req.body)));
exports.reports=handle(req=>reportService.preview(req.user.id,reportOptions(req)));
exports.approve=handle(async(req,res)=>{
  const id=validation.id(req.params.id),input=validation.decision(req.body,false);
  if(req.get('Prefer')?.split(',').some(value=>value.trim()==='respond-async')){
    const result=await require('../services/approvalJobService').enqueue(req.user.id,id,input);
    res.status(result.status==='completed'?200:202).setHeader('Preference-Applied','respond-async');
    return result;
  }
  return review.apply(req.user.id,id,input,false);
});
exports.revision=handle(req=>review.apply(req.user.id,validation.id(req.params.id),validation.decision(req.body,true),true));
exports.notifications=handle(req=>service.notificationList(req.user.id,validation.notifications(req.query)));
exports.markRead=handle(req=>service.markRead(req.user.id,validation.id(req.params.id)));
exports.markAllRead=handle(req=>service.markRead(req.user.id,null));
exports.file=handle(async(req,res)=>{
  let version=await service.pdf(req.user.id,validation.id(req.params.id),req.query.versionId?validation.id(req.query.versionId):null,req.path.startsWith("/repository/"));
  version = await require('../services/approvedPdfService').select(version);
  if (notModified(req, res, version)) return;
  const object=await require('../services/approvedPdfService').open(version);
  if(!object.Body){const error=new Error("The PDF is unavailable.");error.statusCode=404;throw error;}
  res.setHeader("Content-Type","application/pdf");
  res.setHeader("Content-Disposition","attachment; filename*=UTF-8''"+encodeURIComponent(version.file_name));
  object.Body.on("error",error=>res.destroy(error));
  if(req.path.startsWith('/repository/'))require('../services/repositoryUsageService').trackDownload(req,res,validation.id(req.params.id));
  // Mark headers sent before returning so the JSON wrapper cannot write to the stream.
  res.flushHeaders();
  object.Body.pipe(res);
});
exports.exportReport=handle(async(req,res)=>{
  const format=req.params.format;
  if(!["pdf","xlsx"].includes(format)){const error=new Error("Unsupported export format.");error.statusCode=400;throw error;}
  const options=reportOptions(req),report=await reportService.generated(req.user.id,options);
  const buffer=await exportsService[format](report,options.type);
  res.setHeader("Content-Type",format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition",'attachment; filename="department-report.'+format+'"');
  res.send(buffer);
});
