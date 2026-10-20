const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { Readable } = require('node:stream');

function location(key) {
  const root = path.resolve(process.env.LOCAL_MANUSCRIPT_DIR || path.join(__dirname, '../../uploads/manuscripts'));
  return path.join(root, createHash('sha256').update(key).digest('hex') + '.pdf');
}
async function save(key, buffer) {
  const file = location(key);
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(temporary, buffer, { flag: 'wx', mode: 0o600 });
    await fs.rename(temporary, file);
  } finally {
    await fs.unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}
async function read(key) {
  try {
    const buffer = await fs.readFile(location(key));
    return { Body: Readable.from([buffer]), ContentLength: buffer.length, ContentType: 'application/pdf' };
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
async function remove(key) {
  await fs.unlink(location(key)).catch(error => { if (error.code !== 'ENOENT') throw error; });
}
module.exports = { save, read, remove };
