import assert from 'node:assert/strict';
import test from 'node:test';
import { compactValue, exactValue, matchReferenceScenario, performanceColor, performanceDirection,
  referenceSegments, zeroCrossings } from './analytical-display.js';

test('analytical formatting preserves units, compact magnitude, exact values and meaningful small values', () => {
  assert.equal(compactValue(.06, '0%'), '6.0%');
  assert.equal(compactValue(663900, '$#,##0'), '$663.9K');
  assert.equal(compactValue(-1_454_400, '$#,##0'), '−$1.5M');
  assert.equal(compactValue(1250, '[$-409]0'), '1.3K');
  assert.equal(compactValue(0.00021, '0%'), '0.021%');
  assert.equal(compactValue(1200, '0" hours"'), '1.2K hours');
  assert.equal(exactValue(663912.5, '$#,##0'), '$663912.5');
});

test('identical or unknown reference scenarios and unknown preferences leave color neutral', () => {
  const scenarios = [1, 2, 2].map((x) => ({ values: { x } }));
  assert.equal(matchReferenceScenario(scenarios, { x: 1 }), 0);
  assert.equal(matchReferenceScenario(scenarios.slice().reverse(), { x: 1 }), 2);
  assert.equal(matchReferenceScenario(scenarios, { x: 2 }), null);
  assert.equal(matchReferenceScenario(scenarios, { x: 3 }), null);
  assert.equal(performanceDirection('Investment', 'max'), null);
  assert.equal(performanceDirection('Profit change', undefined), null);
  assert.equal(performanceColor(2, 1, null, 'red', 'green', 'gray'), 'gray');
  assert.equal(performanceColor(2, 1, 'min', 'red', 'green', 'gray'), 'red');
  assert.equal(performanceColor(.5, 1, 'min', 'red', 'green', 'gray'), 'green');
});

test('nonmonotonic lines split by outcome and show only actual sampled crossing brackets', () => {
  const points = [-2, 2, 0, -2, -2, 2].map((y, x) => ({ x, y }));
  assert.deepEqual(zeroCrossings(points), [.5, 2, 4.5]);
  assert.equal(referenceSegments(points, 1).flat().filter(({ y }) => y === 1).length, 6);
  assert.deepEqual(zeroCrossings([{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 2, y: 1 }]), []);
});
