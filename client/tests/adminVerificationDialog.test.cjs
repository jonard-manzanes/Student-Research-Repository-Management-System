const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { AdminVerificationDetails } = require('../src/components/admin/AdminQrCode.tsx');
const { Modal } = require('../src/components/ui.tsx');
test('compact historical verification hides raw IDs/disclaimer and provides a 170px QR download', () => {
  const html = renderToStaticMarkup(React.createElement(AdminVerificationDetails, { id: 42, qrSvg: '<svg></svg>', record: {
    source_type: 'historical_import', title: 'Original Historical Research', research_year: 2020,
    verification_id: '11111111-2222-4333-8444-555555555555', verification_scope: 'Long disclaimer that should be hidden.',
  } }));
  assert(html.includes('Original Historical Research')); assert(html.includes('2020'));
  assert(html.includes('historical research collection.')); assert(!html.includes('11111111-2222'));
  assert(!html.includes('Long disclaimer')); assert(html.includes('width="170" height="170"'));
  assert(html.includes('Download QR')); assert(html.includes('download="manuscript-42-qr.svg"'));
});
test('icon-close modal has a single accessible close control and no footer close button', () => {
  const html = renderToStaticMarkup(React.createElement(Modal, { open: true, closeIcon: true, title: 'Archived Historical Record', onClose() {}, children: 'Details' }));
  assert.equal((html.match(/aria-label="Close dialog"/g) || []).length, 1);
  assert(!html.includes('modal-footer')); assert(!html.includes('>Close<')); assert(html.includes('<svg'));
});
