const { extractPdfMetadata } = require('../services/pdfMetadataService');
const { failure } = require('../services/pdfTextService');
const model = require('../models/studentManuscriptModel');

async function extract(req, res, next) {
  try {
    await model.assertActiveStudent(req.user.id);
    if (!req.file) throw failure('Please attach a manuscript PDF.', 400);
    const data = await extractPdfMetadata(req.file.buffer);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, data });
  } catch (error) { return next(error); }
}
module.exports = { extract };
