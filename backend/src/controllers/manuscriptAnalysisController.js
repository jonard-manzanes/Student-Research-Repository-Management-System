const service=require('../services/manuscriptAnalysisService');
const {failure}=require('../services/pdfTextService');
function handler(operation){return async(req,res,next)=>{try{const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<=0)throw failure('Invalid manuscript identifier.',400);const data=await operation(req.user.role,req.user.id,id);res.setHeader('Cache-Control','private, no-store');res.json({success:true,data});}catch(error){next(error);}};}
module.exports={status:handler((role,user,id)=>service.status(role,user,id)),enqueue:handler((role,user,id)=>service.enqueue(role,user,id))};
