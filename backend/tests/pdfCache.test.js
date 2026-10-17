const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
process.env.PDF_CACHE_DIR = path.join(require('node:os').tmpdir(), 'pdf-cache-test-' + randomUUID());
const cache = require('../src/services/pdfCacheService');
const { hashPdf } = require('../src/services/pdfDocumentService');
after(() => fs.rm(process.env.PDF_CACHE_DIR, { recursive: true, force: true }));
test('concurrent processing downloads once; versions and checksum changes remain isolated', async () => {
  const bytes = Buffer.from('%PDF-test-cache'); let downloads = 0;
  const source = { versionId: 1, fileUrl: 'immutable/a.pdf', documentSha256: hashPdf(bytes) };
  const download = async () => { downloads++; await new Promise(resolve => setTimeout(resolve, 10)); return bytes; };
  await Promise.all(Array.from({ length: 10 }, () => cache.get(source, download)));
  assert.equal(downloads, 1);
  await cache.get(source, download); assert.equal(downloads, 1);
  await cache.get({ ...source, versionId: 2 }, download); assert.equal(downloads, 2);
  await assert.rejects(cache.get({ ...source, documentSha256: 'a'.repeat(64) }, download), /checksum mismatch/);
});
test('expiration, disk bound and damaged cached PDFs force safe downloads', async () => {
  const source = { versionId: 5, fileUrl: 'immutable/b.pdf' }, bytes = Buffer.from('%PDF-cache-test'); let count = 0;
  const download = async () => { count++; return bytes; };
  await cache.get(source, download);
  const files = await fs.readdir(process.env.PDF_CACHE_DIR);
  for (const name of files) await fs.utimes(path.join(process.env.PDF_CACHE_DIR, name), new Date(0), new Date(0));
  await cache.cleanup(); assert.deepEqual(await fs.readdir(process.env.PDF_CACHE_DIR), []);
  await cache.get(source, download); assert.equal(count, 2);
  for (const name of await fs.readdir(process.env.PDF_CACHE_DIR)) await fs.writeFile(path.join(process.env.PDF_CACHE_DIR, name), 'damaged');
  await cache.get(source, download); assert.equal(count, 3);
  process.env.PDF_CACHE_MAX_BYTES = '1';
  try { await cache.cleanup(); assert.deepEqual(await fs.readdir(process.env.PDF_CACHE_DIR), []); }
  finally { delete process.env.PDF_CACHE_MAX_BYTES; }
});
