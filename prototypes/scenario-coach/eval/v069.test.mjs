import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advisorContradictions } from '../advisor-factual-checks.mjs';
import { directionEvidence } from '../advisor-direction-evidence.mjs';
import { developmentFixtures } from './v066-cases.mjs';
import { reservedCases as historical } from './v066-holdout.mjs';
import { cases as v068 } from './v068-holdout.mjs';

const supplier = developmentFixtures.find(({ id }) => id === 'supplier').facts;

test('runtime guard catches the demonstrated supplier directional contradiction without blaming the original decision', () => {
  assert.equal(advisorContradictions(supplier, 'The alternative reduces the primary supplier’s order share and performs better in the adverse scenario, but worse in the reference and favorable scenarios.').length, 1);
  assert.deepEqual(advisorContradictions(supplier, 'The alternative performs worse in the adverse scenario. The original performs better in the adverse scenario.'), []);
});

test('runtime guard detects an assertion of an evaluated probe where none was supplied', () => {
  assert.equal(advisorContradictions(supplier, 'The evaluated capacity probe improves the result.').length, 1);
  assert.deepEqual(advisorContradictions(supplier, 'Management could evaluate a smaller allocation.'), []);
});

test('warranty evidence supplies no months and does not claim that the shorter term increases variability', () => {
  const { facts } = v068.find(({ id }) => id === 'warranty');
  const { calculated } = directionEvidence(facts, '');
  assert.equal(calculated.originalDecision[0].format, undefined);
  assert.equal(calculated.userAlternative.comparisons[0][4], 'improves');
  const spread = (index) => Math.max(...calculated.userAlternative.comparisons.map((row) => row[index])) -
    Math.min(...calculated.userAlternative.comparisons.map((row) => row[index]));
  assert.deepEqual([spread(1), spread(2)], [164, 86]);
});

test('repair frequency is an exposure finding without a signed alternative relationship', () => {
  const { facts, businessContext } = historical.find(({ id }) => id === 'fleet-renewal');
  const { calculated } = directionEvidence(facts, businessContext);
  assert.equal(calculated.sensitivity.variable, 'Repair frequency');
  assert.deepEqual(Object.keys(calculated.sensitivity).sort(), ['outcomeSpread', 'range', 'variable']);
});
