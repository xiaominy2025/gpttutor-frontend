import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmDistribution } from './distributions.js';

test('triangular requires explicit ordered values with distinct finite endpoints', () => {
  const draft = { minimum: '0', mode: '0', maximum: '0.06' };
  assert.deepEqual(confirmDistribution('triangular', draft), {
    kind: 'triangular', parameters: { minimum: 0, mode: 0, maximum: 0.06 },
  });
  assert.doesNotThrow(() => confirmDistribution('triangular', { ...draft, mode: '0.06' }));
  assert.throws(() => confirmDistribution('triangular', { ...draft, mode: ' ' }), /finite number/);
  assert.throws(() => confirmDistribution('triangular', { ...draft, maximum: '0' }), /distinct endpoints/);
  assert.throws(() => confirmDistribution('triangular', { ...draft, mode: '1' }), /most likely/);
  assert.throws(() => confirmDistribution('triangular', { minimum: '-1e308', mode: '0', maximum: '1e308' }), /too large/);
});

test('normal has a finite signed mean and a strictly positive finite standard deviation', () => {
  assert.deepEqual(confirmDistribution('normal', { mean: '-2', standardDeviation: '0.25' }), {
    kind: 'normal', parameters: { mean: -2, standardDeviation: 0.25 },
  });
  for (const standardDeviation of ['0', '-1', 'Infinity', '', '1e309']) {
    assert.throws(() => confirmDistribution('normal', { mean: '0', standardDeviation }));
  }
  assert.throws(() => confirmDistribution('normal', { standardDeviation: '1' }), /mean/);
  assert.throws(() => confirmDistribution('other', {}), /supported distribution/);
});
