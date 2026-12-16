import assert from 'node:assert/strict';
import test from 'node:test';
import { tornadoBaselinePlacement } from './tornado-layout.js';

test('the footer aligns with the exact marker or shifts just enough to fit', () => {
  assert.deepEqual(tornadoBaselinePlacement(300, 20, .5, 100), { marker: 150, center: 150 });
  assert.deepEqual(tornadoBaselinePlacement(180, 20, 0, 100), { marker: 20, center: 50 });
  assert.deepEqual(tornadoBaselinePlacement(180, 20, 1, 100), { marker: 160, center: 130 });
});
