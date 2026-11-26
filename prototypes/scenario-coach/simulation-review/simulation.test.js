import test from 'node:test';
import assert from 'node:assert/strict';
import { createRandom, createSampler, parseAlternatives, runSimulation } from './simulation-engine.js';
import { expectedOutcome, percentile, summarize } from './outcomes.js';

const triangular = { kind: 'triangular', parameters: { minimum: 0, mode: 1, maximum: 3 } };
const normal = { kind: 'normal', parameters: { mean: -2, standardDeviation: 3 } };

function sample(distribution, threshold) {
  const draw = createSampler(distribution, createRandom(4_294_967_295));
  const observations = Array.from({ length: 100_000 }, draw);
  const mean = observations.reduce((sum, n) => sum + n, 0) / observations.length;
  return {
    mean,
    variance: observations.reduce((sum, n) => sum + (n - mean) ** 2, 0) / observations.length,
    fraction: observations.filter(x => x <= threshold).length / observations.length,
    bounded: observations.every(x => x >= 0 && x <= 3),
  };
}
const near = (actual, expected, tolerance) => assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' ≈ ' + expected);

test('triangular conforms to the closed-form moments and CDF', () => {
  const stats = sample(triangular, 2);
  near(stats.mean, 4 / 3, .01);
  near(stats.variance, 7 / 18, .012);
  near(stats.fraction, 5 / 6, .008);
  assert.equal(stats.bounded, true);
  for (const mode of [0, 3]) {
    const distribution = { ...triangular, parameters: { ...triangular.parameters, mode } };
    assert.equal(createSampler(distribution, () => 0)(), 0);
    const draw = createSampler(distribution, () => .25);
    near(draw(), mode === 0 ? 3 - 3 * Math.sqrt(.75) : 1.5, 1e-15);
  }
});

test('normal conforms to theoretical mean, variance and one-sigma CDF', () => {
  const stats = sample(normal, 1);
  near(stats.mean, -2, .04);
  near(stats.variance, 9, .18);
  near(stats.fraction, .841344746, .008);
  assert.equal(createSampler(normal, () => 0)(), -2);
  assert.throws(() => createSampler({ ...normal, parameters: { ...normal.parameters, standardDeviation: 0 } }, Math.random));
});

test('seeded generation is repeatable including zero, and refuses non-integer or overflowing seeds', () => {
  const draws = seed => Array.from({ length: 20 }, createRandom(seed));
  assert.deepEqual(draws(0), draws(0));
  assert.notDeepEqual(draws(0), draws(1));
  assert.ok(draws(0).every(x => x >= 0 && x < 1));
  for (const seed of [-1, .1, 2 ** 32, NaN]) assert.throws(() => createRandom(seed), /seed/);
});

test('central interpolation, ties, direction, constant series and extreme finite means', () => {
  assert.equal(percentile([0, 10], .25), 2.5);
  assert.equal(percentile([0, 10], 0), 0);
  assert.equal(percentile([0, 10], 1), 10);
  const outcomes = [-3, 0, 0, 9];
  assert.equal(summarize(outcomes, 80, 0, 'max').probability, .75);
  assert.equal(summarize(outcomes, 80, 0, 'min').probability, .75);
  assert.equal(summarize(outcomes, 80, 10, 'max').probability, 0);
  assert.equal(summarize(outcomes, 80, -4, 'min').probability, 0);
  assert.equal(summarize(outcomes, 80, null, 'min').probability, null);
  const middle = summarize(outcomes, 50, 0, 'max');
  const wider = summarize(outcomes, 95, 0, 'max');
  assert.ok(wider.low <= middle.low && wider.high >= middle.high);
  assert.deepEqual(summarize([2, 2, 2], 80, 2, 'max'), { low: 2, high: 2, probability: 1 });
  assert.equal(expectedOutcome([-1e308, 1e308]), 0);
  assert.equal(expectedOutcome([1e308, 1e308]), 1e308);
});

const ref = cell => ({ sheet: 'Economics', cell });
const inputs = expression => [{
  name: 'Economics', cells: { A1: { value: 1 }, B1: { value: 4 }, C1: { formula: expression } },
}];
const request = {
  uncertainties: [{ input: ref('A1'), distribution: triangular }],
  decision: ref('B1'), alternatives: [0, 2, 5], output: ref('C1'), seed: 27, draws: 300,
};

test('matched trials use identical uncertainty overrides and retain the original model', () => {
  const sheets = inputs('A1+B1*100');
  const source = structuredClone(sheets);
  const result = runSimulation({ ...request, sheets });
  assert.deepEqual(runSimulation({ ...request, sheets }), result);
  assert.notDeepEqual(runSimulation({ ...request, sheets, seed: 28 }), result);
  for (const [index, first] of result.series[0].outcomes.entries()) {
    near(result.series[1].outcomes[index] - first, 200, 1e-12);
    near(result.series[2].outcomes[index] - first, 500, 1e-12);
  }
  assert.deepEqual(sheets, source);
  assert.equal(runSimulation({ ...request, decision: undefined, sheets }).series.length, 1);
  assert.deepEqual(parseAlternatives('5, 0, 2'), [0, 2, 5]);
  for (const text of ['0,0', ',1', '5, NaN', '2']) assert.throws(() => parseAlternatives(text));
});

test('invalid calculations are counted for each alternative and invalid settings are rejected', () => {
  const sheets = inputs('A1/B1');
  const { series } = runSimulation({ ...request, sheets });
  assert.equal(series[0].invalid, request.draws);
  assert.ok(series[0].outcomes.every(Number.isNaN));
  assert.equal(series[1].invalid, 0);
  assert.equal(series[2].invalid, 0);
  assert.throws(() => runSimulation({ ...request, sheets, draws: 1 }), /whole number/);
  assert.throws(() => runSimulation({ ...request, sheets, draws: 1_000_000 }), /work budget/);
  assert.throws(() => runSimulation({ ...request, sheets, alternatives: [1, 1] }), /distinct/);
});
