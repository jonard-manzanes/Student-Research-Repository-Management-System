const model = require('../models/adminDashboardModel');

exports.dashboard = async (req, res, next) => {
  try {
    res.json({ success: true, data: await model.dashboard(req.user.id) });
  } catch (error) { next(error); }
};
