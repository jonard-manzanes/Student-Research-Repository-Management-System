const model = require('../models/similarityModel');
const service = require('../services/similarityService');
const { positiveInteger } = require('../validators/studentManuscriptValidation');
async function report(req, res, next) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const id = positiveInteger(req.params.id, 'manuscript identifier');
    const { source, actor } = await model.source(req.user, id);
    if (req.method === 'POST') {
      if (actor.role === 'student') return res.status(403).json({ success: false, message: 'Students may read their similarity summary but cannot request or modify analysis.' });
      if (req.body?.version !== undefined && req.body.version !== source.version) return res.status(409).json({ success: false, message: 'The manuscript version changed. Reload its details.' });
      await service.request(source, actor.id, true);
    }
    const data = { ...await service.read(source, actor), version: source.version };
    return res.status(['pending', 'processing'].includes(data.status) ? 202 : 200).json({ success: true, data });
  } catch (error) { next(error); }
}
async function admin(req, res, next) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const actor = await model.actor(req.user);
    if (!['admin', 'administrator'].includes(actor.role)) return res.status(403).json({ success: false, message: 'Administrator access required.' });
    if (req.method === 'GET') return res.json({ success: true, data: await model.failures() });
    const db = require('../db/database');
    const [features] = await db.execute('DELETE FROM similarity_text_features WHERE algorithm_version<>?', [require('../services/similarityAlgorithm').VERSION]);
    const [texts] = await db.execute('DELETE FROM manuscript_text_cache WHERE pipeline_version<>?', [require('../models/manuscriptTextModel').PIPELINE]);
    return res.json({ success: true, data: { removedFeatureCaches: features.affectedRows, removedTextCaches: texts.affectedRows } });
  } catch (error) { next(error); }
}
module.exports = { report, admin };
