const model = require('../models/grammarModel');
const service = require('../services/grammarService');
const { failure } = require('../services/pdfTextService');
const ignores = require('../models/grammarIgnoreModel');
const { preferenceFor, applyPreferences } = require('../services/grammarIgnoreService');
async function handle(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) throw failure('Invalid manuscript identifier.', 400);
    const source = await model.currentVersion(req.user, id);
    if (!source) throw failure('Manuscript PDF version not found or access denied.', 404);
    let data = req.method === 'POST' ? await service.start(source, { refresh: req.query.recheck === 'true' }) : await service.status(source);
    if (data.status === 'completed') data = applyPreferences(data, await ignores.list(source.manuscriptId));
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(['queued', 'processing'].includes(data.status) ? 202 : 200).json({ success: true, data });
  } catch (error) { return next(error); }
}
async function ignore(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) throw failure('Invalid manuscript identifier.', 400);
    const source = await model.currentVersion(req.user, id);
    if (!source) throw failure('Manuscript PDF version not found or access denied.', 404);
    const report = await service.status(source);
    if (req.method === 'DELETE') {
      if (!/^[a-f0-9]{64}$/.test(req.params.preferenceId)) throw failure('Invalid ignore preference.', 400);
      await ignores.remove(source.manuscriptId, req.params.preferenceId);
    } else {
      const { findingId, scope, versionId, contentHash } = req.body || {};
      if (typeof findingId !== 'string' || findingId.length > 512 || typeof contentHash !== 'string' || !/^[a-f0-9]{64}$/.test(contentHash) || !Number.isSafeInteger(versionId)) throw failure('Invalid grammar finding selection.', 400);
      await ignores.save(source.manuscriptId, req.user.id, preferenceFor(report, findingId, scope, versionId, contentHash));
    }
    const preferences = await ignores.list(source.manuscriptId);
    const data = report.status === 'completed' ? applyPreferences(report, preferences) : { ...report, ignorePreferences: preferences };
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, data });
  } catch (error) { return next(error); }
}
module.exports = { handle, ignore };
