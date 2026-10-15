const { createHash } = require('node:crypto');

function normalizeTitle(title) {
  return title.normalize('NFKC').toLowerCase().replace(/['’‘`]/gu, '')
    .replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/gu, ' ').trim();
}
function similarTitle(first, second) {
  if (first === second) return true;
  const a = new Set(first.split(' ')), b = new Set(second.split(' '));
  if (Math.min(a.size, b.size) < 4) return false;
  const intersection = [...a].filter(word => b.has(word)).length;
  return intersection / new Set([...a, ...b]).size >= 0.8;
}
const hashPdf = buffer => createHash('sha256').update(buffer).digest('hex');
module.exports = { normalizeTitle, similarTitle, hashPdf };
