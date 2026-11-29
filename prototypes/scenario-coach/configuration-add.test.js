import assert from 'node:assert/strict';
import test from 'node:test';
import { appendMappings, missingConfiguration } from './configuration-add.js';
import { keyOf } from './mapped-analysis.js';

const ref = (cell, sheet = 'Model') => ({ sheet, cell });
const [first, second, outcome] = [ref('B2'), ref('B3', 'Inputs'), ref('C2')];
const workbook = new Map([
  [keyOf(ref('A2')), { value: 'Demand' }],
  [keyOf(ref('A3', 'Inputs')), { value: 'Unit cost' }],
  [keyOf(first), { value: 10 }],
  [keyOf(second), { value: 20 }],
  [keyOf(outcome), { value: 40, formula: 'B2*4' }],
]);
const inspect = (cell) => workbook.get(keyOf(cell));
const resolve = (cell) => inspect(cell)?.value;
const original = {
  variables: [], inputs: [], objective: { label: null, cells: [] }, secondary: [],
  scenarios: [{ name: ref('D1'), sources: {} }, { name: ref('E1'), sources: {} }],
};

test('cross-sheet batch adds independent rows and preserves the shared scenario columns', () => {
  const next = appendMappings(original, 'variables', [first, second], resolve, inspect);
  assert.deepEqual(next.variables, [
    { label: ref('A2'), input: first },
    { label: ref('A3', 'Inputs'), input: second },
  ]);
  assert.equal(next.scenarios, original.scenarios);
  assert.equal(original.variables.length, 0);
  const withOutcome = appendMappings(next, 'outputs', [outcome], resolve, inspect);
  assert.match(missingConfiguration(withOutcome, inspect), /every shared scenario/);
  const complete = { ...withOutcome, scenarios: next.scenarios.map(item => ({ ...item,
    sources: { [keyOf(first)]: first, [keyOf(second)]: second },
  })) };
  assert.equal(missingConfiguration(complete, inspect), '');
});

test('a duplicate, formula input or missing cell rejects the entire batch', () => {
  assert.throws(() => appendMappings(original, 'inputs', [first, first], resolve, inspect), /already mapped/);
  assert.throws(() => appendMappings(original, 'variables', [first, outcome], resolve, inspect), /editable numeric/);
  assert.throws(() => appendMappings(original, 'outputs', [outcome, ref('G7')], resolve, inspect), /numeric result/);
  assert.equal(original.inputs.length, 0);
  assert.equal(original.secondary.length, 0);
});
