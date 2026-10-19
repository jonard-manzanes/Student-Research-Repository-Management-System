const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const model = require('../src/models/historicalImportModel');
const controller = require('../src/controllers/historicalImportController');
after(() => require('../src/db/database').end());

async function preview(record, qr = '<svg>stored QR</svg>') {
  const originals = { transaction: model.transaction, detail: model.detail };
  const queries = []; let status, payload, failure;
  const connection = { execute: async (sql, values) => { queries.push({ sql, values }); return [[{ qr_svg: qr }]]; } };
  model.transaction = async (admin, operation) => { assert.equal(admin, 7); return operation(connection); };
  model.detail = async (connection, id) => { assert.equal(id, 42); return record; };
  try {
    const response = { headersSent: false, setHeader() {}, status(value) { status = value; return this; }, json(value) { payload = value; } };
    await controller.previewQr({ user: { id: 7 }, params: { id: '42' } }, response, error => { failure = error; });
    if (failure) throw failure;
    return { status, payload, queries };
  } finally { Object.assign(model, originals); }
}
test('student QR previews read only the current eligible approved version SVG', async () => {
  const result = await preview({ id: 42, source_type: 'student_submission', repository_eligible: 1, student_qr_eligible: 1 });
  assert.equal(result.status, 200); assert.equal(result.payload.data.qr_svg, '<svg>stored QR</svg>');
  assert.match(result.queries[0].sql, /v.version_number=m.current_version/);
  assert.deepEqual(result.queries[0].values, [42]);
});
test('archived historical previews use the stored historical SVG', async () => {
  const result = await preview({ id: 42, source_type: 'historical_import', status: 'archived' });
  assert.equal(result.status, 200); assert.match(result.queries[0].sql, /FROM historical_imports/);
});
test('ineligible student and draft historical records cannot preview QR codes', async () => {
  for (const record of [
    { id: 42, source_type: 'student_submission', repository_eligible: 0, student_qr_eligible: 1 },
    { id: 42, source_type: 'student_submission', repository_eligible: 1, student_qr_eligible: 0 },
    { id: 42, source_type: 'historical_import', status: 'draft' },
  ]) {
    const result = await preview(record); assert.equal(result.status, 404); assert.equal(result.queries.length, 0);
  }
});
test('missing or empty stored QR codes return 404', async () => {
  for (const qr of [null, '', '  ']) assert.equal((await preview({ id: 42, source_type: 'historical_import', status: 'archived' }, qr)).status, 404);
});
