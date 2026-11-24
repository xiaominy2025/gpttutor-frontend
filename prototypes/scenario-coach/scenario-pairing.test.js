import assert from 'node:assert/strict';
import test from 'node:test';
import { keyOf } from './mapped-analysis.js';
import { replaceInputs } from './mapping-transaction.js';
import { applyScenarioMappings, planScenarioColumn, planScenarioMappings } from './scenario-pairing.js';

const ref = (cell, sheet = 'Model') => ({ cell, sheet });
const variable = (row) => ({ input: ref('B' + row), label: ref('A' + row) });
const model = { name: 'Model', cells: Object.fromEntries(Object.entries({
  B8: 'Likely', C8: 'Recession', D8: 'Strong', A9: 'Demand', A10: 'Price', A11: 'Material', A12: 'Fixed',
  B9: .06, C9: .02, D9: .08, B10: .02, C10: .01, D10: .04,
  B11: .02, C11: .01, D11: .04, B12: .02, C12: .01, D12: .04,
}).map(([cell, value]) => [cell, { value }])) };
const makeScenario = (column, rows, inputRows = [9, 10, 11], sheet = 'Model', header = 8) => ({
  name: ref(column + header, sheet),
  sources: Object.fromEntries(inputRows.map((row, i) => [keyOf(ref('B' + row)), ref(column + rows[i], sheet)])),
});
const mapping = { variables: [9, 10, 11].map(variable), inputs: [],
  scenarios: ['B', 'C', 'D'].map((column) => makeScenario(column, [9, 10, 11])) };
const resolver = (sheets) => ({ sheet, cell } = {}) => sheets.find(({ name }) => name === sheet)?.cells[cell]?.value;

test('shifted variables produce table-based proposals and only checked assumptions change', () => {
  const after = replaceInputs(mapping, [10, 11, 12].map((row, index) => ({
    group: 'variables', index, ref: ref('B' + row),
  })));
  const paired = { ...after, variables: [10, 11, 12].map(variable) };
  const correct = planScenarioMappings(mapping, paired, [model], resolver([model]));
  assert.equal(correct.suggestions.length, 9);
  assert.deepEqual(correct.suggestions.slice(0, 3).map(({ ref }) => ref.cell), ['B10', 'C10', 'D10']);
  const partial = applyScenarioMappings(paired, [correct.suggestions[1]]);
  assert.equal(partial.scenarios[0].sources[keyOf(ref('B10'))].cell, 'B9');
  assert.equal(partial.scenarios[1].sources[keyOf(ref('B10'))].cell, 'C10');
  assert.equal(paired.scenarios[1].sources[keyOf(ref('B10'))].cell, 'C9');
  const declined = planScenarioMappings(mapping, after, [model], resolver([model]));
  assert.equal(declined.suggestions.length, 0);
  assert.equal(declined.review.length, 9);
});

test('correcting labels on the reported one-row offset restores B9 through D11 suggestions', () => {
  const stale = { ...mapping,
    variables: mapping.variables.map((item, i) => ({ ...item, label: ref('A' + (i + 10)) })),
    scenarios: ['B', 'C', 'D'].map((column) => makeScenario(column, [10, 11, 12])),
  };
  const plan = planScenarioMappings(stale, { ...stale, variables: mapping.variables }, [model], resolver([model]));
  assert.deepEqual(plan.suggestions.map(({ ref }) => ref.cell),
    ['B9', 'C9', 'D9', 'B10', 'C10', 'D10', 'B11', 'C11', 'D11']);
});

test('a newly mapped scenario heading uses agreeing peer rows and leaves conflicts for manual mapping', () => {
  const newColumn = { ...mapping, scenarios: [...mapping.scenarios.slice(0, 2), { name: ref('D8'), sources: {} }] };
  const resolve = resolver([model]);
  assert.deepEqual(planScenarioColumn(newColumn, 2, [model], resolve, new Set()).map(({ ref }) => ref.cell), ['D9', 'D10', 'D11']);
  const conflicting = { ...newColumn, scenarios: [
    newColumn.scenarios[0], makeScenario('C', [9, 11, 10]), newColumn.scenarios[2],
  ] };
  assert.deepEqual(planScenarioColumn(conflicting, 2, [model], resolve, new Set()).map(({ ref }) => ref.cell), ['D9']);
  assert.deepEqual(planScenarioColumn(conflicting, 2, [model], resolve, new Set(['scenarios:1:4'])), []);
});

test('label review finds a separate table with different row offsets and respects explicit mappings', () => {
  const separate = { name: 'Scenarios', cells: {
    E2: { value: 'Base' }, D6: { value: 'Demand' }, D7: { value: 'Price' }, D9: { value: 'Material' },
    E6: { value: .06 }, E7: { value: .02 }, E9: { value: .01 },
  } };
  const sheets = [model, separate], resolve = resolver(sheets);
  const before = { ...mapping, scenarios: [makeScenario('E', [6, 7, 9], [9, 10, 11], 'Scenarios', 2)] };
  const after = { ...before, variables: [{ ...variable(9), label: ref('A10') }, ...before.variables.slice(1)] };
  assert.equal(planScenarioMappings(before, after, sheets, resolve).suggestions[0].ref.cell, 'E7');
  assert.deepEqual(planScenarioMappings(before, after, sheets, resolve, new Set(['scenarios:1:2'])).review, []);
  const fixed = applyScenarioMappings(after, planScenarioMappings(before, after, sheets, resolve).suggestions);
  assert.deepEqual(planScenarioMappings(before, fixed, sheets, resolve).cleared, ['scenarios:1:2']);
  separate.cells.D8 = { value: 'Price' };
  separate.cells.E8 = { value: .03 };
  const ambiguous = planScenarioMappings(before, after, sheets, resolve);
  assert.deepEqual(ambiguous.suggestions, []);
  assert.deepEqual(ambiguous.review, ['scenarios:1:2']);
});
