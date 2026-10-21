const { test, before, after } = require('node:test');
require('./helpers/approvedAdviserSession')(test);
const assert = require('node:assert/strict');
const model = require('../src/models/adviserReviewModel');
const db = require('../src/db/database');
const service = require('../src/services/adviserAbstractSummaryService');
const original = { model: model.getReviewableManuscript, fetch: global.fetch, key: process.env.OPENAI_API_KEY, aiModel: process.env.OPENAI_MODEL };
const abstract = 'This study evaluates document retrieval in a student research repository. Researchers compared submission workflows across departments using a structured assessment. The results showed improved access to research materials and more consistent record management. The study recommends further assessment across a broader range of academic programs.';
const summary = 'The study assessed student research repository workflows and found improved access to research materials and more consistent record management.';
const provider = content => ({ ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(content) } }] }) });
let server, base, calls = 0;
before(async () => {
  process.env.JWT_SECRET = 'adviser-summary-tests'; process.env.OPENAI_API_KEY = 'test'; process.env.OPENAI_MODEL = 'test-model';
  model.getReviewableManuscript = async (adviser, id) => {
    if (id === 404 || adviser === 99) return null;
    if (id === 500) throw new Error('Database unavailable');
    return { id, current_version: 1, title: 'Title must not reach AI', abstract: id === 422 ? '' : abstract };
  };
  global.fetch = async (url, options) => {
    if (!String(url).startsWith('https://api.openai.com')) return original.fetch(url, options);
    calls++;
    const body = JSON.parse(options.body);
    assert.deepEqual(JSON.parse(body.messages[1].content), { abstract });
    assert.match(body.messages[0].content, /ONLY the supplied research abstract/);
    return provider({ summary });
  };
  const app = require('express')(); app.use('/api/adviser', require('../src/routes/adviserReviewRoutes'));
  app.use((err, req, res, next) => res.status(err.statusCode || 500).json({ success: false, message: err.statusCode ? err.message : 'An internal server error occurred' }));
  server = app.listen(0); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api/adviser/manuscripts`;
});
after(async () => {
  model.getReviewableManuscript = original.model; global.fetch = original.fetch;
  for (const [name, value] of [['OPENAI_API_KEY', original.key], ['OPENAI_MODEL', original.aiModel]]) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
  await new Promise(resolve => server.close(resolve)); await db.end();
});
async function request({ id = 1, user = 1, role = 'adviser', token = true } = {}) {
  return fetch(`${base}/${id}/abstract-summary`, { method: 'POST', headers: token ? { Authorization: 'Bearer ' + require('jsonwebtoken').sign({ id: user, role, email: 'test@example.invalid' }, process.env.JWT_SECRET) } : {} });
}
test('assigned adviser receives real AI summary based only on saved abstract, with cache reuse', async () => {
  const response = await request(); assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, { summary });
  const previousCalls = calls;
  assert.equal((await request()).status, 200); assert.equal(calls, previousCalls);
  const previousModel = model.getReviewableManuscript;
  model.getReviewableManuscript = async () => null;
  try { assert.equal((await request()).status, 404); assert.equal(calls, previousCalls); }
  finally { model.getReviewableManuscript = previousModel; }
});
test('authentication, adviser role, assignment and missing abstract are enforced before AI', async () => {
  const previousCalls = calls;
  for (const [input, status] of [[{ token: false }, 401], [{ role: 'student' }, 403], [{ user: 99 }, 404], [{ user: 3, id: 'bad' }, 400], [{ user: 4, id: 422 }, 422], [{ user: 5, id: 404 }, 404], [{ user: 6, id: 500 }, 500]]) {
    assert.equal((await request(input)).status, status);
  }
  assert.equal(calls, previousCalls);
});
test('changed abstract and version invalidate generated summaries without changing saved text', async () => {
  let current = { abstract, current_version: 1 };
  const previousModel = model.getReviewableManuscript;
  model.getReviewableManuscript = async () => current;
  let generated = 0;
  const generate = async (url, options) => { generated++; assert.deepEqual(JSON.parse(JSON.parse(options.body).messages[1].content), { abstract: current.abstract }); return provider({ summary }); };
  try {
    await service.summarize(10, 10, generate); await service.summarize(10, 10, generate); assert.equal(generated, 1);
    current = { ...current, abstract: abstract + ' Further studies are planned.' };
    await service.summarize(10, 10, generate); assert.equal(generated, 2);
    current.current_version++;
    await service.summarize(10, 10, generate); assert.equal(generated, 3);
    assert.equal(current.abstract, abstract + ' Further studies are planned.');
  } finally { model.getReviewableManuscript = previousModel; }
});
test('invalid output, provider errors and missing AI configuration are handled safely', async () => {
  for (const output of [{ summary: '' }, { summary: 'word '.repeat(121) }, { summary: 12 }, { summary, extra: 'invalid' }]) {
    await assert.rejects(service.summarize(20, 20, async () => provider(output)), { statusCode: 502 });
  }
  await assert.rejects(service.summarize(21, 21, async () => { throw new Error('private provider detail'); }), { statusCode: 503 });
  await assert.rejects(service.summarize(22, 22, async () => ({ ok: false, status: 429 })), { statusCode: 429 });
  delete process.env.OPENAI_API_KEY;
  try { await assert.rejects(service.summarize(23, 23), { statusCode: 503 }); }
  finally { process.env.OPENAI_API_KEY = 'test'; }
});
test('summary generation has an independent rate limit', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await request({ user: 30 })).status, 200);
  const response = await request({ user: 30 }); assert.equal(response.status, 429); assert(response.headers.get('Retry-After'));
});
test('assigned department head receives the abstract summary; other heads and roles are rejected before AI', async () => {
  const headModel = require('../src/models/headWorkspaceModel');
  const previous = { context: headModel.context, manuscript: headModel.manuscript };
  headModel.context = async id => ({ id, department_id: 1 });
  headModel.manuscript = async (head, id) => {
    if (id === 404) { const error = new Error('Manuscript not found.'); error.statusCode = 404; throw error; }
    return { id, department_head_id: 6, current_version: 1, abstract };
  };
  const app = require('express')(); app.use('/api/head', require('../src/routes/headWorkspaceRoutes'));
  app.use((err, req, res, next) => res.status(err.statusCode || 500).json({ success: false, message: err.statusCode ? err.message : 'An internal server error occurred' }));
  const headServer = app.listen(0); await new Promise(resolve => headServer.once('listening', resolve));
  const call = ({ id = 1, user = 6, role = 'department_head' } = {}) => fetch(`http://127.0.0.1:${headServer.address().port}/api/head/manuscripts/${id}/abstract-summary`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + require('jsonwebtoken').sign({ id: user, role, email: 'head@example.invalid' }, process.env.JWT_SECRET) },
  });
  try {
    const response = await call(); assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).data, { summary });
    const previousCalls = calls;
    assert.equal((await call()).status, 200); assert.equal(calls, previousCalls);
    for (const [input, status] of [[{ user: 7 }, 403], [{ role: 'adviser' }, 403], [{ id: 404 }, 404], [{ id: 'bad' }, 400]]) {
      assert.equal((await call(input)).status, status);
    }
    assert.equal(calls, previousCalls);
  } finally {
    Object.assign(headModel, previous);
    await new Promise(resolve => headServer.close(resolve));
  }
});
