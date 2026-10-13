const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const crop = require('../src/utils/profilePhotoCrop.ts');
const landscape = { width: 1200, height: 600 };

test('zoom 1 covers the square viewport and starts centred', () => {
  const scale = crop.coverScale(landscape);
  assert.equal(scale, 250 / 600);
  assert.deepEqual(crop.centeredOffset(landscape, scale), { x: -125, y: 0 });
  assert.deepEqual(crop.cropRectangle(crop.centeredOffset(landscape, scale), scale), { x: 300, y: 0, size: 600 });
});

test('dragging never exposes empty space around the photo', () => {
  const scale = crop.coverScale(landscape);
  assert.deepEqual(crop.clampOffset({ x: 50, y: 30 }, landscape, scale), { x: 0, y: 0 });
  assert.deepEqual(crop.clampOffset({ x: -999, y: -30 }, landscape, scale), { x: -250, y: 0 });
});

test('zooming keeps the viewport centre fixed and stays within bounds', () => {
  const base = crop.coverScale(landscape);
  const start = crop.centeredOffset(landscape, base);
  const zoomed = crop.zoomOffset(start, landscape, base, base * 2);
  const before = crop.cropRectangle(start, base), after = crop.cropRectangle(zoomed, base * 2);
  assert.equal(after.size, before.size / 2);
  assert.equal(after.x + after.size / 2, before.x + before.size / 2);
  assert.equal(after.y + after.size / 2, before.y + before.size / 2);
  const corner = crop.zoomOffset({ x: 0, y: 0 }, landscape, base * 2, base);
  assert.deepEqual(corner, crop.clampOffset(corner, landscape, base));
});

test('a smaller mobile preview selects the same source area after offsets are rescaled', () => {
  const desktop = crop.coverScale(landscape, 250) * 1.5, mobile = crop.coverScale(landscape, 200) * 1.5;
  const offset = crop.clampOffset({ x: -300, y: -40 }, landscape, desktop, 250);
  const rescaled = { x: offset.x * 200 / 250, y: offset.y * 200 / 250 };
  const a = crop.cropRectangle(offset, desktop, 250), b = crop.cropRectangle(rescaled, mobile, 200);
  for (const key of ['x', 'y', 'size']) assert.ok(Math.abs(a[key] - b[key]) < 1e-9, key);
});
