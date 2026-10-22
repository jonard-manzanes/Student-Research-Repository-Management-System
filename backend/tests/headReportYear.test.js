const { test } = require('node:test');
const assert = require('node:assert/strict');
const presentation = require('../src/services/headReportPresentation');
const { parse } = require('../src/validators/headReportValidation');

test('report research year filter validates single calendar years', () => {
  assert.equal(parse({ year: '2026' }).year, 2026);
  for (const year of ['2025-2026', 'invalid', '1899', '10000']) {
    assert.throws(() => parse({ year }), error => error.statusCode === 400);
  }
});

test('supporting manuscript cells align with research year column', () => {
  const report = { reportType: 'output' };
  const table = presentation.details(report, [{ id: 1, authors: ['Student'], research_year: 2026, academic_year: null }]);
  const index = table.columns.findIndex(column => column.key === 'research_year');
  assert.equal(table.columns[index].label, 'Research year');
  assert.equal(table.rows[0].cells[index], 2026);
  assert.equal(table.columns.some(column => column.key === 'academic_year'), false);
});

test('year breakdown counts research years and preserves missing values', () => {
  const tables = presentation.secondary({ reportType: 'output', byProgram: [], byYear: [], byDomain: [],
    manuscripts: [{ research_year: 2026 }, { research_year: 2026 }, { research_year: 2025 }, { research_year: null }] });
  const table = tables.find(table => table.title === 'Research output by research year');
  assert.deepEqual(table.rows.map(row => row.cells), [[2025, 1], [2026, 2], ['Not recorded', 1]]);
});
