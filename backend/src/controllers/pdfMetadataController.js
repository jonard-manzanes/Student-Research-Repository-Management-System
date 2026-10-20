const { extractPdfMetadata } = require('../services/pdfMetadataService');
const { formatExtractedMetadata } = require('../services/pdfMetadataFormattingService');
const { failure } = require('../services/pdfTextService');
const model = require('../models/studentManuscriptModel');
const jobs = require('../services/pdfMetadataJobs');

async function extract(req, res, next) {
  try {
    await model.assertActiveStudent(req.user.id);
    if (!req.file) throw failure('Please attach a manuscript PDF.', 400);
    if ((req.get('Prefer') || '').split(',').some(value => value.trim().toLowerCase() === 'respond-async')) {
      const data = jobs.start(req.user.id, req.file.buffer);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Preference-Applied', 'respond-async');
      return res.status(202).json({ success: true, data });
    }
    const data = await formatExtractedMetadata(await extractPdfMetadata(req.file.buffer));
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, data });
  } catch (error) { return next(error); }
}
async function status(req, res, next) {
  try {
    await model.assertActiveStudent(req.user.id);
    if (!/^[a-f0-9-]{36}$/.test(req.params.jobId)) throw failure('Invalid extraction job identifier.', 400);
    const data = jobs.read(req.user.id, req.params.jobId);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(data.status === 'processing' ? 202 : 200).json({ success: true, data });
  } catch (error) { return next(error); }
}
module.exports = { extract, status };
