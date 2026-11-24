import assert from 'node:assert/strict';
import test from 'node:test';
import { compactValue, exactValue, matchReferenceScenario, performanceColor, performanceDirection,
  scenarioCurveColor, scenarioCurveRegions, zeroCrossings } from './analytical-display.js';

test('analytical formatting preserves units, compact magnitude, exact values and meaningful small values', () => {
  assert.equal(compactValue(.06, '0%'), '6.0%');
  assert.equal(compactValue(663900, '$#,##0'), '$664K');
  assert.equal(compactValue(999500, '$#,##0'), '$1.0M');
  assert.equal(compactValue(-571200, '$#,##0'), '−$571K');
  assert.equal(compactValue(4, '0', 'integer'), '4');
  assert.equal(compactValue(1.025, '0.0', 'continuous'), '1.025');
  assert.equal(compactValue(-1_454_400, '$#,##0'), '−$1.5M');
  assert.equal(compactValue(1250, '[$-409]0'), '1K');
  assert.equal(compactValue(0.00021, '0%'), '0.021%');
  assert.equal(compactValue(1200, '0" hours"'), '1K hours');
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

test('zero crossings appear only at actual sampled crossing brackets', () => {
  const points = [-2, 2, 0, -2, -2, 2].map((y, x) => ({ x, y }));
  assert.deepEqual(zeroCrossings(points), [.5, 2, 4.5]);
  assert.deepEqual(zeroCrossings([{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 2, y: 1 }]), []);
});

test('scenario-relative intervals preserve a flat best region and support reversed input order', () => {
  const analysis = { rows: [10, -5, 15].map((y) => ({ entries: [{ values: [y] }] })) };
  const curve = { references: [{ x: 6 }, { x: 2 }, { x: 8 }],
    points: [{ x: 2, y: 0 }, { x: 6, y: 10 }, { x: 8, y: 10 }] };
  const regions = scenarioCurveRegions(analysis, curve, 'max', 0);
  assert.equal(scenarioCurveColor(4, regions), '#D58E8E');
  assert.equal(scenarioCurveColor(7, regions), '#68A88F');
  const reversed = { references: [{ x: 6 }, { x: 8 }, { x: 2 }], points: [
    { x: 2, y: 10 }, { x: 6, y: 5 }, { x: 8, y: 0 },
  ] };
  assert.equal(scenarioCurveColor(3, scenarioCurveRegions(analysis, reversed, 'max', 0)), '#68A88F');
  assert.equal(scenarioCurveColor(7, scenarioCurveRegions(analysis, reversed, 'max', 0)), '#D58E8E');
  assert.equal(scenarioCurveRegions(analysis, { ...curve, points: [
    { x: 2, y: 0 }, { x: 6, y: 12 }, { x: 8, y: 10 },
  ] }, 'max', 0), null);
  assert.equal(scenarioCurveRegions(analysis, curve, 'max', null), null);
});
