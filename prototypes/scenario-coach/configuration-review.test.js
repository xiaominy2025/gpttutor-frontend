import assert from 'node:assert/strict';
import test from 'node:test';
import { carryReview, promoteObjective, relatedReview, selectSinglePrimary } from './configuration-review.js';

const ref = (cell) => ({ sheet: 'Model', cell });
const prior = {
  variables: [{ input: ref('A1'), label: ref('B1') }],
  inputs: [{ input: ref('C1'), label: ref('D1') }],
  objective: { cells: [ref('E1')], label: ref('F1') },
  secondary: [{ cells: [ref('E2')], label: ref('F2') }],
  direction: 'min',
};

test('batch reference changes flag every counterpart and ignore unchanged mappings', () => {
  assert.deepEqual(relatedReview(prior, { ...prior,
    variables: [{ ...prior.variables[0], input: ref('A2') }],
    inputs: [{ ...prior.inputs[0], label: ref('D2') }],
    secondary: [{ ...prior.secondary[0], cells: [ref('E3')] }],
  }), ['scenarios:1:0', 'decisions:0:1', 'outputs:1:0']);
});

test('promoting an output preserves preference and follows pending review', () => {
  const next = promoteObjective(prior, 0);
  assert.equal(next.objective, prior.secondary[0]);
  assert.equal(next.secondary[0], prior.objective);
  assert.equal(next.direction, 'min');
  assert.deepEqual(carryReview(['outputs:1:0'], prior, next), ['outputs:0:0']);
});

test('sole valid output is designated while multiple valid outputs preserve the current choice', () => {
  assert.equal(selectSinglePrimary(prior, () => true), prior);
  const sole = { ...prior, objective: { cells: [], removed: true }, primaryChosen: false };
  const assigned = selectSinglePrimary(sole, () => true);
  assert.equal(assigned.objective, prior.secondary[0]);
  assert.equal(assigned.primaryChosen, true);
  assert.deepEqual(assigned.secondary, []);
  assert.equal(selectSinglePrimary(sole, () => false), sole);
});
