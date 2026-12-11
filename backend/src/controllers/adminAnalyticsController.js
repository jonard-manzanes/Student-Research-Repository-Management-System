const model = require('../models/adminAnalyticsModel');
const validation = require('../validators/adminAnalyticsValidation');
const reports = require('../services/adminReportService');
const { pdf } = require('../services/adminReportPdfService');
exports.analytics = async (req,res,next) => {
  try { res.set('Cache-Control','no-store').json({success:true,data:await model.analytics(req.user.id,validation.parse(req.query))}); }
  catch (error) { next(error); }
};
exports.generate = async (req,res,next) => {
  try { res.set('Cache-Control','no-store').status(201).json({success:true,data:await reports.generate(req.user.id,validation.report(req.body))}); }
  catch (error) { next(error); }
};
exports.export = async (req,res,next) => {
  try {
    if (!/^[a-f0-9]{32}$/.test(req.params.id) || !['pdf','csv'].includes(req.params.format)) validation.fail('Invalid report identifier or format.');
    const report = await reports.get(req.user.id,req.params.id);
    const body = req.params.format === 'pdf' ? await pdf(report) : Buffer.from(reports.csv(report),'utf8');
    res.set({'Cache-Control':'no-store','Content-Type':req.params.format==='pdf'?'application/pdf':'text/csv; charset=utf-8',
      'Content-Disposition':`inline; filename="evsu-${report.type}-${report.generatedAt.slice(0,10)}.${req.params.format}"`, 'X-Content-Type-Options':'nosniff'}).send(body);
  } catch (error) { next(error); }
};
