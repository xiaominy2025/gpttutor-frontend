import test from 'node:test';
import assert from 'node:assert/strict';
import { tornadoGutter } from './tornado-layout.js';

test('edge clearance fits the largest actual label on either edge', () => {
  assert.equal(tornadoGutter(400, [32, 45.4, 27]), 25);
  assert.equal(tornadoGutter(400, [6]), 8);
});

test('narrow plots retain at least half the row for the common scale', () => {
  assert.equal(tornadoGutter(120, [200]), 30);
  assert.equal(tornadoGutter(120, []), 8);
});

test('edge clearance grows when a formatted label widens', () => {
  assert.equal(tornadoGutter(300, [18, 20]), 12);
  assert.equal(tornadoGutter(300, [18, 52]), 28);
  assert.equal(tornadoGutter(0, [52]), 0);
});
