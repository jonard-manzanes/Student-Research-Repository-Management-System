const { createHash } = require('node:crypto');

// Called only AFTER the endpoint has checked current resource authorization.
// Identity comes from MySQL, so a matching conditional request never reads R2.
function notModified(req, res, version) {
  const digest = createHash('sha256').update(JSON.stringify([
    version.id, version.version_number, version.file_url, version.document_sha256 || null,
  ])).digest('hex');
  const etag = `W/"${digest}"`;
  res.setHeader('ETag', etag);
  res.setHeader('X-Manuscript-Version', String(version.version_number));
  res.setHeader('X-Manuscript-Version-Id', String(version.id));
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Access-Control-Expose-Headers', 'ETag, X-Manuscript-Version, X-Manuscript-Version-Id');
  res.vary('Authorization');
  const candidates = (req.get('If-None-Match') || '').split(',').map(value => value.trim().replace(/^W\//, ''));
  const log = event => {
    if (process.env.PDF_PREVIEW_LOG === 'true') console.info(`[pdf-preview] ${event} identity=${digest.slice(0, 16)}`);
  };
  if (!candidates.includes(etag.replace(/^W\//, ''))) {
    log('r2-download-request');
    return false;
  }
  log('not-modified; r2-skipped');
  res.status(304).end();
  return true;
}
module.exports = { notModified };
