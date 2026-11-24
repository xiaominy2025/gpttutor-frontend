import assert from 'node:assert/strict';
import test from 'node:test';
import { decisionValue, resetDecision, suggestedDecision, tradeoffs, updateDecisionRange } from './de-risking.js';
import { sensitivitySampler } from './current-sensitivity.js';

test('decision controls handle integer, continuous, negative and zero originals', () => {
  assert.deepEqual(suggestedDecision(4, 'Additional machine #'), { min: 2, max: 6, value: 4, step: 1 });
  assert.deepEqual(suggestedDecision(-10, 'Price'), { min: -15, max: -5, value: -10, step: null });
  assert.equal(suggestedDecision(0, 'Price').min, null);
  const odd = suggestedDecision(5, 'Number of machines');
  assert.deepEqual([odd.min, odd.max, decisionValue(odd, odd.min, 5)], [2.5, 7.5, 3]);
  assert.equal(suggestedDecision(100, 'Machine price', '$0').step, null);
  const original = suggestedDecision(4, 'Additional machine #');
  assert.equal(updateDecisionRange(original, 6, 5), null);
  assert.equal(updateDecisionRange(original, Infinity, 7), null);
  const edited = updateDecisionRange(original, 5, 7);
  assert.equal(edited.value, 5);
  assert.deepEqual(resetDecision(edited, 4), { min: 4, max: 7, value: 4, step: 1 });
});

test('trade-offs respect direction and report absolute changes for zero original exposure', () => {
  const original = { min: -2, max: 8, spread: 10 };
  const alternative = { min: -1, max: 6, spread: 7 };
  assert.deepEqual(tradeoffs(original, alternative, 'max'), { first: 1, second: -2, exposure: -.3, exposureIsPercent: true });
  assert.equal(tradeoffs(original, alternative, 'min').first, -2);
  assert.deepEqual(tradeoffs({ min: 0, max: 0, spread: 0 }, alternative, null),
    { first: -1, second: 6, exposure: 7, exposureIsPercent: false });
});

test('decision overrides retain identical uncertainty samples and expose invalid alternatives', () => {
  const variable = { key: 'x' };
  const analysis = { variables: [variable], scenarios: [{ title: 'Low', values: { x: 0 } }, { title: 'High', values: { x: 1 } }],
    confirmedInputs: { x: .5 }, alternatives: [{ values: { decision: 4 } }],
    evaluate: ({ x }, decision, change) => {
      const amount = change?.decision ?? decision.values.decision;
      if (amount < 0) throw Error('Invalid amount');
      return { values: [Math.min(x, .5) * amount] };
    },
  };
  const original = sensitivitySampler(analysis).sample(variable, analysis.confirmedInputs);
  const alternative = sensitivitySampler(analysis, { decision: 3 }).sample(variable, analysis.confirmedInputs);
  assert.deepEqual(original.points.map(({ x }) => x), alternative.points.map(({ x }) => x));
  assert.equal(original.max, 2);
  assert.equal(alternative.max, 1.5);
  assert.throws(() => sensitivitySampler(analysis, { decision: -1 }).sample(variable, analysis.confirmedInputs), /Invalid amount/);
});
