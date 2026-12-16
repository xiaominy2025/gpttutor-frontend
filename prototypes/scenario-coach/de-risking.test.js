import assert from 'node:assert/strict';
import test from 'node:test';
import { comparisonAxis, decisionIncrement, decisionTicks, decisionValue, dialFraction, evaluateAlternativeScenarios, resetDecision, suggestedDecision, updateDecisionRange } from './de-risking.js';

test('case decision bounds seed the editable dial and invalid bounds retain the legacy fallback', () => {
  const bounds = { min: 25000, max: 50000 };
  const decision = suggestedDecision(39000, 'Packs', '#,##0', bounds);
  assert.deepEqual(decision, { ...bounds, value: 39000, step: 1 });
  assert.equal(suggestedDecision(20000, 'Packs', '#,##0', bounds).value, 25000);
  assert.deepEqual(suggestedDecision(39000, 'Packs', '#,##0', { min: 50000, max: 25000 }),
    suggestedDecision(39000, 'Packs', '#,##0'));
  assert.deepEqual(updateDecisionRange(decision, 27000, 49000, 39000),
    { min: 27000, max: 49000, value: 39000, step: 1 });
});

test('dial maps the left, top and right to the full range', () => {
  assert.equal(dialFraction(-86, 0), 0);
  assert.equal(dialFraction(0, -86), .5);
  assert.equal(dialFraction(86, 0), 1);
});

test('dial increments use model count formats and adapt to the selected continuous range', () => {
  assert.equal(decisionIncrement(suggestedDecision(4, 'Additional machine #')), 1);
  assert.equal(decisionIncrement(suggestedDecision(200, 'Capacity', '#,##0')), 1);
  const price = suggestedDecision(10.5, 'Unit cost');
  assert.equal(decisionIncrement(price), .2);
  assert.equal(decisionIncrement(updateDecisionRange(price, 5.25, 55.75)), 1);
});

test('dial ticks follow integer positions or automatically spaced continuous values', () => {
  assert.deepEqual(decisionTicks({ min: 2, max: 6, step: 1 }, 4), [2, 3, 4, 5, 6]);
  assert.deepEqual(decisionTicks({ min: 2.5, max: 6.5, step: 1 }, 4), [3, 4, 5, 6]);
  const wide = decisionTicks({ min: 2, max: 5000, step: 1 }, 4);
  assert.ok(wide.length <= 11 && wide.every(Number.isInteger));
  assert.deepEqual(decisionTicks({ min: 5.25, max: 15.75, step: null }, 10.5),
    [6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
});

test('comparison axis includes zero and samples with modest, asymmetric padding', () => {
  for (const [min, max] of [[-1454400, 1331200], [-10, -2], [2, 10], [0, 0]]) {
    const { domain, ticks } = comparisonAxis(min, max);
    assert.ok(domain[0] <= Math.min(min, 0) && domain[1] >= Math.max(max, 0));
    assert.ok(ticks.includes(0) && ticks.length >= 2 && ticks.length <= 6);
    assert.ok(ticks.every((tick) => tick >= domain[0] && tick <= domain[1]));
  }
  assert.deepEqual(comparisonAxis(-10, 2).domain, [-10.9, 2.9]);
});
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

test('alternative scenario evaluation uses every assumption without altering the scenario snapshot', () => {
  const values = Object.freeze({ demand: 4, price: 6 });
  const analysis = { scenarios: [{ title: 'High', values }, { title: 'Low', values: { demand: 2, price: 5 } }],
    alternatives: [{ values: { machines: 4 } }],
    evaluate: (inputs, decision, overrides) => ({
      values: [inputs.demand * inputs.price * (overrides.machines ?? decision.values.machines)],
    }) };
  assert.deepEqual(evaluateAlternativeScenarios(analysis, { machines: 2 }), [48, 20]);
  assert.deepEqual(values, { demand: 4, price: 6 });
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
