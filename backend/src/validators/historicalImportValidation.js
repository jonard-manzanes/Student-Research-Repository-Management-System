const { createHash } = require('node:crypto');
function fail(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }
function text(value, label, max, required = true) {
  if (value == null && !required) return '';
  if (typeof value !== 'string') fail(`${label} must be text.`);
  const clean = value.normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/<[^>]*>/g, '').trim();
  if ((required && !clean) || clean.length > max) fail(`${label} is required and must be at most ${max} characters.`);
  return clean;
}
function id(value) { const result = Number(value); if (!Number.isSafeInteger(result) || result < 1) fail('Invalid record identifier.'); return result; }
function capitalizeName(value) {
  return value.replace(/\s+/gu, ' ').toLowerCase()
    .replace(/(^|[^\p{L}\p{M}])(\p{L})/gu, (_, boundary, letter) => boundary + letter.toUpperCase());
}
function list(value, label, max) {
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { fail(`${label} must be a list.`); } }
  if (!Array.isArray(value) || !value.length || value.length > max) fail(`Enter 1–${max} ${label}.`);
  const items = value.map(item => text(item, label, 200));
  if (new Set(items.map(item => item.toLowerCase())).size !== items.length) fail(`Remove duplicate ${label}.`);
  return items;
}
function metadata(body) {
  const researchYear = Number(body.researchYear);
  if (!Number.isInteger(researchYear) || researchYear < 1900 || researchYear > new Date().getUTCFullYear()) fail('Enter a valid original research year.');
  if (![true, false, 'true', 'false'].includes(body.publicationAuthorized)) fail('Record publication authorization.');
  return {
    title: text(body.title, 'Research title', 500), abstract: text(body.abstract, 'Abstract', 10000),
    keywords: list(body.keywords, 'keywords', 20), authors: list(body.authors, 'authors', 30).map(capitalizeName),
    adviserName: capitalizeName(text(body.adviserName, 'Original adviser', 200)),
    headName: capitalizeName(text(body.headName, 'Original department head', 200)),
    researchYear, departmentId: id(body.departmentId), programId: id(body.programId),
    sourceInformation: text(body.sourceInformation, 'Source information', 10000, false),
    approvalEvidence: text(body.approvalEvidence, 'Prior approval evidence', 10000, false),
    publicationAuthorized: body.publicationAuthorized === true || body.publicationAuthorized === 'true', accessLevel: 'public_metadata',
  };
}
function duplicateKey(input) {
  const title = input.title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return createHash('sha256').update(`${title}|${input.researchYear}|${input.programId}`).digest('hex');
}
async function pdf(file) {
  if (!file || file.mimetype !== 'application/pdf' || !file.originalname.toLowerCase().endsWith('.pdf') || !Buffer.isBuffer(file.buffer) || file.buffer.length > 50 * 1024 * 1024 || file.buffer.subarray(0, 5).toString() !== '%PDF-') fail('Upload a valid PDF of at most 50 MB.');
  let task;
  try {
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    task = getDocument({ data: new Uint8Array(file.buffer), isEvalSupported: false, useSystemFonts: false });
    const document = await task.promise;
    if (!document.numPages) fail('The PDF has no pages.');
  } catch { fail('The PDF is unreadable or encrypted.'); }
  finally { if (task) await task.destroy(); }
  return createHash('sha256').update(file.buffer).digest('hex');
}
module.exports = { fail, text, id, metadata, duplicateKey, pdf };
