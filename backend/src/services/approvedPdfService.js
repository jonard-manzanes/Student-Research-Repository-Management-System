const { Readable } = require('node:stream');
const storage = require('./r2Service');
const { download } = require('./pdfDownloadService');
const { hashPdf } = require('./pdfDocumentService');

async function create(version) {
  const source = await download({ fileUrl: version.file_url });
  const originalHash = hashPdf(source);
  if (version.document_sha256 && version.document_sha256 !== originalHash) {
    throw Object.assign(new Error('Original manuscript checksum mismatch. Approval was cancelled.'), { statusCode: 422 });
  }
  return { key: null, checksum: originalHash, originalHash };
}

async function select(version) {
  return version;
}

async function open(version) {
  return storage.getPdfObject(version.file_url);
}

async function openReadable(version) {
  const object = await open(version);
  if (object.Body) return object;
  const source = await download({ fileUrl: version.file_url });
  return {
    Body: Readable.from([source]),
    ContentLength: source.length,
    ContentType: 'application/pdf',
  };
}

module.exports = { create, select, open: openReadable };
