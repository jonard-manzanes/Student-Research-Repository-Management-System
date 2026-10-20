const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { S3Client } = require('@aws-sdk/client-s3');
const local = require('../src/services/localManuscriptStorage');
const storage = require('../src/services/r2Service');

test('uploads save locally, reads avoid cloud, deletes and failed uploads remove copies', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'local-manuscripts-'));
  const settings = { LOCAL_MANUSCRIPT_DIR: directory, R2_ENDPOINT: 'https://storage.example', R2_BUCKET_NAME: 'test', R2_ACCOUNT_ID: 'test', R2_ACCESS_KEY_ID: 'test', R2_SECRET_ACCESS_KEY: 'test' };
  const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
  Object.assign(process.env, settings);
  t.after(async () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await fs.rm(directory, { recursive: true, force: true });
  });
  let calls = 0, fail = false;
  t.mock.method(S3Client.prototype, 'send', async () => {
    calls++;
    if (fail) throw new Error('Cloud unavailable');
    return { cloud: true };
  });
  const bytes = Buffer.from('%PDF-local-copy');
  const url = await storage.uploadPdf({ buffer: bytes }, 'manuscripts/version-1.pdf');
  const object = await storage.getPdfObject(url);
  const chunks = [];
  for await (const chunk of object.Body) chunks.push(chunk);
  assert.deepEqual(Buffer.concat(chunks), bytes);
  assert.equal(calls, 1);
  await assert.rejects(storage.getPdfObject('https://other.example/test/file.pdf'), /not a valid object/);
  await storage.deletePdf('manuscripts/version-1.pdf');
  assert.equal(await local.read('manuscripts/version-1.pdf'), null);
  assert.equal((await storage.getPdfObject(url)).cloud, true);
  fail = true;
  await assert.rejects(storage.uploadPdf({ buffer: bytes }, 'failed.pdf'), /Cloud unavailable/);
  assert.equal(await local.read('failed.pdf'), null);
  await assert.rejects(storage.uploadPdf({}, 'invalid.pdf'), /buffer is required/);
  await local.save('../../outside.pdf', bytes);
  assert.deepEqual((await fs.readdir(directory)).filter(name => !/^[a-f0-9]{64}\.pdf$/.test(name)), []);
});
