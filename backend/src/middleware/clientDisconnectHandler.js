// Multer forwards an error when an incomplete upload loses its socket. There
// is no connected client to send an HTTP 500 to in this case.
module.exports = function clientDisconnectHandler(error, req, res, next) {
  if (!req.aborted && !(req.destroyed && !req.complete)) return next(error);
  console.info('Client disconnected before the request body completed.', {
    method: req.method, path: req.path,
  });
  if (!res.destroyed) res.destroy();
};
