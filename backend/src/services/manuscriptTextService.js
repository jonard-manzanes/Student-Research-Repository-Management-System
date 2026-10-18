const model = require('../models/manuscriptTextModel');
const pdfCache = require('./pdfCacheService');
const extraction = require('./grammarPreprocessingService');
const { hashPdf } = require('./pdfDocumentService');
const { download } = require('./pdfDownloadService');
const pending = new Map();
async function get(source, onProgress = () => {}) {
  const key = model.digest([model.identity(source), source.documentSha256 || null]);
  if (pending.has(key)) return pending.get(key);
  const task = (async () => {
    const saved = await model.read(source); if (saved) return saved;
    const release = await model.lock(source);
    try {
      const shared = await model.read(source); if (shared) return shared;
      onProgress({ stage: 'downloading' });
      const buffer = await pdfCache.get(source, download);
      const prepared = await extraction.preprocessPdf(buffer, onProgress);
      return await model.save(source, hashPdf(buffer), prepared);
    } finally { await release(); }
  })();
  pending.set(key, task);
  try { return await task; } finally { pending.delete(key); }
}
module.exports = { get };
