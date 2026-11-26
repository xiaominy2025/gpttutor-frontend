import test from 'node:test';
import assert from 'node:assert/strict';
import { averageRanks, rankAssociation } from './sensitivity.js';
import { runSimulation, parseAlternatives } from './simulation-engine.js';

test('midranks, signed association and undefined constant series', () => {
  const x = averageRanks([1, 2, 2, 4]);
  assert.deepEqual([...x], [0, 1.5, 1.5, 3]);
  assert.ok(Math.abs(rankAssociation(x, averageRanks([1, 3, 2, 4])) - 4.5 / Math.sqrt(22.5)) < 1e-12);
  assert.equal(rankAssociation(x, averageRanks([4, 2, 2, 1])), -1);
  assert.equal(rankAssociation(x, averageRanks([1, 1, 1, 1])), null);
});

test('decision changes association sign; negative outcomes remain valid; structural errors fail before progress', () => {
  const input = cell => ({sheet: 'Model', cell});
  const job = { sheets: [{name: 'Model', cells: {A1: {value: 1}, B1: {value: 1}, C1: {formula: 'A1*B1-100'}}}],
    uncertainties: [{input: input('A1'), distribution: {kind: 'triangular', parameters: {minimum: 0, mode: 1, maximum: 2}}}],
    decision: input('B1'), alternatives: [-1, 0, 1], output: input('C1'), draws: 100, seed: 123 };
  const progress = [];
  const { series } = runSimulation(job, value => progress.push(value));
  assert.deepEqual(series.map(item => item.sensitivity[0]), [-1, null, 1]);
  assert.ok(series.every(item => item.invalid === 0 && item.outcomes.every(value => value < 0)));
  assert.equal(progress.at(-1), 100);
  assert.ok(progress.every((value, i) => i === 0 || value > progress[i-1]));
  assert.throws(() => runSimulation({...job, decision: input('C1')}, () => assert.fail()), /editable numeric/);
  assert.throws(() => runSimulation({...job, decision: input('A1')}, () => assert.fail()), /distinct workbook cell/);
  assert.throws(() => parseAlternatives('1,2,3,4,5,6,7'), /at most 6/);
});
