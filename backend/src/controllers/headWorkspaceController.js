const service=require("../services/headWorkspaceService");
const review=require("../models/headReviewModel");
const validation=require("../validators/headWorkspaceValidation");
const exportsService=require("../services/headReportExportService");
const {getPdfObject}=require("../services/r2Service");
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
const reportTypes=["all","output","status","approved","program","accreditation"];
function reportOptions(req){
  const options=validation.filters(req.query);
  const type=req.query.type||"all";
  if(typeof type!=="string"||!reportTypes.includes(type)){const error=new Error("Invalid report type.");error.statusCode=400;throw error;}
  return {...options,type};
}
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
exports.reports=handle(req=>service.report(req.user.id,reportOptions(req)));
exports.approve=handle(req=>review.apply(req.user.id,validation.id(req.params.id),validation.decision(req.body,false),false));
exports.revision=handle(req=>review.apply(req.user.id,validation.id(req.params.id),validation.decision(req.body,true),true));
exports.notifications=handle(req=>service.notificationList(req.user.id,validation.notifications(req.query)));
exports.markRead=handle(req=>service.markRead(req.user.id,validation.id(req.params.id)));
exports.markAllRead=handle(req=>service.markRead(req.user.id,null));
exports.file=handle(async(req,res)=>{
  const version=await service.pdf(req.user.id,validation.id(req.params.id),req.query.versionId?validation.id(req.query.versionId):null,req.path.startsWith("/repository/"));
  const object=await getPdfObject(version.file_url);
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
  const options=reportOptions(req),report=await service.report(req.user.id,options);
  const buffer=await exportsService[format](report,options.type);
  res.setHeader("Content-Type",format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition",'attachment; filename="department-report.'+format+'"');
  res.send(buffer);
});
