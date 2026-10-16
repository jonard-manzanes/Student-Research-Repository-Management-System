const model = require('../models/adminActivityLogModel');
exports.list = async (req,res,next) => {
  res.setHeader('Cache-Control','no-store');
  try { res.json({success:true,data:await model.list(req.user.id)}); }
  catch(error) { next(error); }
};
