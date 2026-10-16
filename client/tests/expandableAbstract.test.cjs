const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);
require.extensions['.css'] = () => {};
const React = require('react');
const { ExpandableAbstract } = require('../src/components/ExpandableAbstract.tsx');

function harness(height, run) {
  const originals = { state: React.useState, ref: React.useRef, id: React.useId, effect: React.useEffect,
    window: global.window, document: global.document, observer: global.ResizeObserver };
  const element = { scrollHeight: height, clientWidth: 300 };
  const states = []; let index = 0, effect, cleanup, resize, disconnected = false;
  React.useState = initial => { const slot = index++; if (!(slot in states)) states[slot] = initial;
    return [states[slot], value => { states[slot] = typeof value === 'function' ? value(states[slot]) : value; }]; };
  React.useRef = () => ({ current: element }); React.useId = () => 'abstract-test';
  React.useEffect = callback => { effect ||= callback; };
  global.window = { getComputedStyle: () => ({ lineHeight: '20px' }), addEventListener() {}, removeEventListener() {} };
  global.document = {};
  global.ResizeObserver = class { constructor(callback) { resize = callback; } observe() {} disconnect() { disconnected = true; } };
  const text = 'Original abstract paragraph one.\n\nOriginal abstract paragraph two.';
  const render = () => { index = 0; const child = ExpandableAbstract({ text }); return child.type(child.props); };
  try {
    render(); cleanup = effect();
    run({ render, element, text, resize: () => resize(), unmount: () => cleanup(), disconnected: () => disconnected });
  } finally {
    cleanup?.(); React.useState = originals.state; React.useRef = originals.ref; React.useId = originals.id; React.useEffect = originals.effect;
    for (const [name, value] of [['window', originals.window], ['document', originals.document], ['ResizeObserver', originals.observer]]) {
      if (value === undefined) delete global[name]; else global[name] = value;
    }
  }
}
test('long abstract starts at four lines and expands/collapses without changing source paragraphs', () => harness(160, h => {
  let [paragraph, button] = h.render().props.children;
  assert.match(paragraph.props.className, /line-clamp-4/); assert.equal(paragraph.props.children, h.text);
  assert.equal(button.props.children, 'Show more'); assert.equal(button.props['aria-expanded'], false);
  assert.equal(button.props['aria-controls'], paragraph.props.id);
  button.props.onClick(); [paragraph, button] = h.render().props.children;
  assert.doesNotMatch(paragraph.props.className, /line-clamp/); assert.equal(paragraph.props.children, h.text);
  assert.equal(button.props.children, 'Show less'); assert.equal(button.props['aria-expanded'], true);
  button.props.onClick(); assert.match(h.render().props.children[0].props.className, /line-clamp-4/);
}));
test('short or exactly four-line abstracts do not show a toggle', () => {
  for (const height of [20, 80]) harness(height, h => { assert.equal(h.render().props.children[1], false); });
});
test('responsive width changes remeasure actual overflow and hide an unnecessary toggle', () => harness(80, h => {
  assert.equal(h.render().props.children[1], false);
  h.element.clientWidth = 150; h.element.scrollHeight = 160; h.resize();
  assert.equal(h.render().props.children[1].props.children, 'Show more');
  h.element.clientWidth = 600; h.element.scrollHeight = 40; h.resize();
  assert.equal(h.render().props.children[1], false);
  h.unmount(); assert.equal(h.disconnected(), true);
}));
test('changing source text remounts the stateful display in its collapsed state', () => {
  assert.notEqual(ExpandableAbstract({ text: 'First abstract' }).key, ExpandableAbstract({ text: 'Second abstract' }).key);
});
