import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advisorContradictions } from '../advisor-factual-checks.mjs';
import { evidence692 } from '../advisor-v0692.mjs';
import { developmentFixtures } from './v066-cases.mjs';
import { cases } from './v068-holdout.mjs';

test('evidence places the direction, units and original reference scope in separate fields', () => {
  const { facts } = developmentFixtures.find(({ id }) => id === 'supplier');
  const { calculated } = evidence692(facts, '');
  assert.deepEqual(calculated.objective, { name: 'Operating cost', preference: 'minimize', format: 'unspecified' });
  assert.equal(calculated.originalDecision[0].format, 'unspecified');
  assert.equal(calculated.referenceExposure.scope, 'original decision relative to its reference outcome');
  assert.deepEqual(calculated.userAlternative.comparisons[1], ['Reference', 98, 105, 7, 'worsens']);
});

test('scoped contradictions reject reversed reference exposure and wrong cost direction', () => {
  const { facts } = developmentFixtures.find(({ id }) => id === 'risk-capture');
  assert.equal(advisorContradictions(facts, 'At the reference, downside exposure is larger than upside exposure.').length, 1);
  assert.deepEqual(advisorContradictions(facts, 'At the reference, upside exposure is larger than downside exposure.'), []);
  const supplier = developmentFixtures.find(({ id }) => id === 'supplier').facts;
  assert.equal(advisorContradictions(supplier, 'The alternative improves operating cost by 7 in the reference scenario.').length, 1);
  assert.deepEqual(advisorContradictions(supplier, 'The alternative worsens operating cost by 7 in the reference scenario.'), []);
});

test('a direct warranty unit claim is blocked if neither the format nor the context supplies a time unit', () => {
  const { facts } = cases.find(({ id }) => id === 'warranty');
  const draft = 'The selected eight-month warranty warrants review.';
  assert.equal(advisorContradictions(facts, draft).length, 1);
  assert.deepEqual(advisorContradictions(facts, draft, 'The alternatives are measured in months.'), []);
  assert.deepEqual(advisorContradictions(facts, 'Review customer reactions over the coming months.'), []);
  assert.deepEqual(advisorContradictions(facts, 'Consider testing an eight-month warranty.'), []);
});

test('an explicit percentage attached to an evaluated unformatted share is blocked', () => {
  const { facts } = developmentFixtures.find(({ id }) => id === 'supplier');
  const draft = 'The evaluated 8% primary-supplier share has mixed costs.';
  assert.equal(advisorContradictions(facts, draft).length, 1);
  assert.deepEqual(advisorContradictions(facts, draft, 'Supply share is reported as a percent.'), []);
  assert.deepEqual(advisorContradictions(facts, 'Consider testing an 8% primary-supplier share.'), []);
});
