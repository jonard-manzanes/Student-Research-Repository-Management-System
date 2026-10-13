const service = require('../services/adviserAssignmentService');
const codes = require('../services/adviserJoinCodeService');
function handle(run, status = 200) {
  return async (req, res, next) => {
    try { res.status(status).json({ success: true, data: await run(req) }); }
    catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message, ...(error.data ? { data: error.data } : {}) });
      // Raw request bodies/codes are never logged.
      next(error);
    }
  };
}
module.exports = {
  status: handle(req => service.status(req.user.id)), join: handle(req => service.join(req.user.id, req.body), 201),
  adviserOverview: handle(req => service.adviserOverview(req.user.id)),
  generate: handle(req => codes.generate(req.user.id, req.body), 201), regenerate: handle(req => codes.generate(req.user.id, req.body, true), 201),
  revoke: handle(req => codes.revoke(req.user.id)), decide: handle(req => service.decide(req.user.id, req.params.id, req.params.decision)),
  headOverview: handle(req => service.headOverview(req.user.id)), headStudent: handle(req => service.headStudent(req.user.id, req.params.studentId)),
  reassign: handle(req => service.reassign(req.user.id, req.params.studentId, req.body)),
};
