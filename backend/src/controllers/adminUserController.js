const service = require('../services/adminUserService');
exports.remove = async (req,res,next) => {
  try {
    const { id } = req.params;
    if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id)<1) return res.status(400).json({success:false,message:'Invalid account ID.'});
    res.json({success:true,data:await service.remove(req.user.id,id)});
  } catch(error) { next(error); }
};
exports.list = async (req,res,next) => {
  try { res.json({success:true,data:await service.list(req.user.id)}); } catch(error) { next(error); }
};
exports.save = async (req,res,next) => {
  try {
    const id = req.params.id;
    if (id && (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id)<1)) return res.status(400).json({success:false,message:'Invalid account ID.'});
    res.status(id ? 200 : 201).json({success:true,data:await service.save(req.user.id,id,req.body)});
  } catch(error) { next(error); }
};
