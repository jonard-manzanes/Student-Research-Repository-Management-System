const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};
// Drive the actual hook through state updates and effect cleanup without a DOM renderer.
function createResource() {
  const slots = [];
  let index = 0;
  const react = {
    useState(initial) {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = initial;
      return [slots[slot], next => { slots[slot] = typeof next === 'function' ? next(slots[slot]) : next; }];
    },
    useRef(initial) {
      const slot = index++;
      return slots[slot] ??= { current: initial };
    },
    useEffect(effect, deps) {
      const slot = index++;
      const old = slots[slot];
      if (!old || deps.some((value, i) => value !== old.deps[i])) {
        old?.cleanup?.();
        slots[slot] = { deps, cleanup: effect() };
      }
    },
  };
  const filename = require.resolve('../src/hooks/useManuscriptPdf.ts');
  delete require.cache[filename];
  const originalLoad = Module._load;
  Module._load = function(name, parent, ...rest) {
    return name === 'react' && parent?.filename === filename ? react : originalLoad.call(this, name, parent, ...rest);
  };
  let hook;
  try { hook = require(filename).useManuscriptPdf; } finally { Module._load = originalLoad; }
  return {
    render(token = 'student-token', id = 101, file = 'latest.pdf', version = 1) { index = 0; return hook(token, id, file, version); },
    cleanup() { slots.forEach(slot => slot?.cleanup?.()); },
  };
}
test('preview and download share one PDF read, reset across files, and release private URLs', async () => {
  const originalFetch = global.fetch;
  const originalDocument = global.document;
  const originalWindow = global.window;
  const resource = createResource();
  let reads = 0;
  const downloads = [];
  global.fetch = async () => { reads++; return new Response('%PDF-test', { headers: { 'Content-Type': 'application/pdf' } }); };
  global.document = { body: { append() {} }, createElement: () => ({ click() { downloads.push(this.download); }, remove() {} }) };
  global.window = { setTimeout: callback => { callback(); } };
  try {
    await resource.render().loadPdf('preview');
    const url = resource.render().previewUrl;
    assert.ok(url.startsWith('blob:'));
    await resource.render().loadPdf('download');
    assert.equal(reads, 1);
    assert.deepEqual(downloads, ['latest.pdf']);
    resource.render().closePreview();
    assert.equal(resource.render().previewUrl, '');
    await resource.render().loadPdf('preview');
    assert.equal(reads, 1);
    await resource.render('student-token', 102, 'other.pdf').loadPdf('download');
    assert.equal(reads, 2);
    assert.deepEqual(downloads, ['latest.pdf', 'other.pdf']);
    assert.equal(resource.render('student-token', 102, 'other.pdf').previewUrl, '');
    await resource.render('student-token', 102, 'other.pdf', 2).loadPdf('download');
    assert.equal(reads, 3, 'a new version with the same filename fetches a fresh PDF');
  } finally {
    resource.cleanup();
    global.fetch = originalFetch;
    global.document = originalDocument;
    global.window = originalWindow;
  }
});
test('concurrent document controls share an in-flight read and unmount aborts it', async () => {
  const originalFetch = global.fetch;
  const resource = createResource();
  let reads = 0;
  let signal;
  let resolve;
  global.fetch = async (_url, options) => { reads++; signal = options.signal; return new Promise(done => { resolve = done; }); };
  try {
    const first = resource.render().loadPdf('preview');
    await resource.render().loadPdf('download');
    assert.equal(reads, 1);
    resource.cleanup();
    assert.equal(signal.aborted, true);
    resolve(new Response('%PDF-test', { headers: { 'Content-Type': 'application/pdf' } }));
    await first;
    assert.equal(resource.render().previewUrl, '');
  } finally { resource.cleanup(); global.fetch = originalFetch; }
});
