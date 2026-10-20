const { extractPdfMetadata } = require('../services/pdfMetadataService');
const { formatExtractedMetadata } = require('../services/pdfMetadataFormattingService');
const { suggest } = require('../services/keywordSuggestionService');
const { failure } = require('../services/pdfTextService');

async function extract(req, res, next) {
  try {
    if (!req.file) throw failure('Please attach a manuscript PDF.', 400);
    const data = await formatExtractedMetadata(await extractPdfMetadata(req.file.buffer));
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, data });
  } catch (error) { return next(error); }
}

async function keywords(req, res, next) {
  try {
    if (!req.file) throw failure('Please attach a manuscript PDF.', 400);
    const { title, abstract = '' } = req.body;
    if (typeof title !== 'string' || title.length > 500 || typeof abstract !== 'string' || abstract.length > 10000) {
      throw failure('Invalid title or abstract length.', 400);
    }
    const keywords = await suggest({ buffer: req.file.buffer, title, abstract });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, data: { keywords } });
  } catch (error) { return next(error); }
}

module.exports = { extract, keywords };
