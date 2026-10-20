const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const multer = require('multer');
const handler = require('../src/middleware/clientDisconnectHandler');

test('incomplete disconnected requests are handled, while connected failures keep the existing error flow', t => {
  t.mock.method(console, 'info', () => {});
  const error = new Error('Request aborted');
  let destroyed = 0, forwarded = 0;
  const response = { destroy() { destroyed++; } };
  handler(error, { aborted: true, method: 'POST', path: '/upload' }, response, () => assert.fail('Not an internal error'));
  handler(error, { destroyed: true, complete: false }, response, () => assert.fail('Not an internal error'));
  handler(error, { aborted: false, destroyed: false, complete: false }, response, value => { assert.equal(value, error); forwarded++; });
  handler(error, { destroyed: true, complete: true }, response, () => forwarded++);
  assert.equal(destroyed, 2); assert.equal(forwarded, 2);
});
test('a real partial multipart upload never reaches extraction or the HTTP 500 handler', async t => {
  t.mock.method(console, 'info', () => {});
  const app = express(); let extracted = false, internalError = false, observed;
  const disconnected = new Promise(resolve => { observed = resolve; });
  app.post('/extract', multer({ storage: multer.memoryStorage() }).single('pdf'), (req, res) => { extracted = true; res.end(); });
  app.use((error, req, res, next) => { handler(error, req, res, next); observed(req.aborted); });
  app.use((error, req, res, next) => { internalError = true; res.status(500).end(); });
  const server = app.listen(0); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = http.request({ port: server.address().port, path: '/extract', method: 'POST',
    headers: { 'content-type': 'multipart/form-data; boundary=partial', 'content-length': 100000 } });
  request.on('error', () => {});
  const received = new Promise(resolve => server.once('request', resolve));
  request.write('--partial\r\nContent-Disposition: form-data; name="pdf"; filename="paper.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-');
  await received; request.destroy();
  assert.equal(await disconnected, true);
  assert.equal(extracted, false); assert.equal(internalError, false);
});
