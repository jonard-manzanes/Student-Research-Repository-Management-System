const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { validatePdf, hashPdf } = require('./pdfDocumentService');
const pending = new Map();
const root = () => path.resolve(process.env.PDF_CACHE_DIR || path.join(__dirname, '../../.cache/processing-pdfs'));
const positive = (name, fallback) => Number(process.env[name]) > 0 ? Number(process.env[name]) : fallback;
async function cleanup() {
  const directory = root(); await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const entries = [];
  for (const name of await fs.readdir(directory)) {
    if (/^[a-f0-9]{64}\.pdf\.[a-f0-9-]+\.tmp$/.test(name)) {
      const file = path.join(directory, name);
      try {
        if (Date.now() - (await fs.stat(file)).mtimeMs > 3600000) await fs.unlink(file);
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      continue;
    }
    if (!/^[a-f0-9]{64}\.pdf$/.test(name)) continue;
    const file = path.join(directory, name);
    try { entries.push({ file, ...await fs.stat(file) }); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  entries.sort((a, b) => b.mtimeMs - a.mtimeMs); let size = 0;
  for (const entry of entries) {
    if (Date.now() - entry.mtimeMs > positive('PDF_CACHE_TTL_SECONDS', 86400) * 1000 || size + entry.size > positive('PDF_CACHE_MAX_BYTES', 512 * 1024 * 1024)) {
      await fs.unlink(entry.file).catch(error => { if (error.code !== 'ENOENT') throw error; });
    } else size += entry.size;
  }
}
async function get(source, download) {
  const key = createHash('sha256').update(JSON.stringify([source.versionId, source.fileUrl, source.documentSha256 || null])).digest('hex');
  if (pending.has(key)) return pending.get(key);
  const task = (async () => {
    await cleanup(); const file = path.join(root(), key + '.pdf');
    try {
      const buffer = await fs.readFile(file); validatePdf(buffer);
      if (!source.documentSha256 || hashPdf(buffer) === source.documentSha256) return buffer;
    } catch (error) { if (error.code !== 'ENOENT' && !error.statusCode) throw error; }
    const buffer = await download(source); validatePdf(buffer);
    if (source.documentSha256 && hashPdf(buffer) !== source.documentSha256) throw new Error('PDF checksum mismatch');
    const temp = file + '.' + randomUUID() + '.tmp';
    try { await fs.writeFile(temp, buffer, { mode: 0o600, flag: 'wx' }); await fs.rename(temp, file); }
    finally { await fs.unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
    await cleanup(); return buffer;
  })();
  pending.set(key, task);
  try { return await task; } finally { pending.delete(key); }
}
const timer = setInterval(() => cleanup().catch(error => console.error('PDF cache cleanup failed:', error.code)), 60000); timer.unref();
module.exports = { get, cleanup };
