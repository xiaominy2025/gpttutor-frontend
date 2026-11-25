import test from 'node:test';
import assert from 'node:assert/strict';
import { tornadoEndpoint } from './tornado-layout.js';

test('interior labels follow the bar endpoint without reference to the baseline', () => {
  assert.deepEqual(tornadoEndpoint(.49, 400, 46), { anchor: 196, center: 196 });
  assert.deepEqual(tornadoEndpoint(.5, 400, 46), { anchor: 200, center: 200 });
  assert.deepEqual(tornadoEndpoint(.501, 400, 46), { anchor: 200.4, center: 200.4 });
});

test('edge labels stay inside while retaining the true anchor for a leader', () => {
  assert.deepEqual(tornadoEndpoint(0, 120, 46), { anchor: 0, center: 23 });
  assert.deepEqual(tornadoEndpoint(1, 120, 46), { anchor: 120, center: 97 });
  assert.deepEqual(tornadoEndpoint(1, 30, 46), { anchor: 30, center: 15 });
});

test('labels overlapping the baseline move only enough to clear it', () => {
  assert.deepEqual(tornadoEndpoint(.48, 400, 46, .5), { anchor: 192, center: 174 });
  assert.deepEqual(tornadoEndpoint(.52, 400, 46, .5), { anchor: 208, center: 226 });
  assert.deepEqual(tornadoEndpoint(.95, 400, 46, .99), { anchor: 380, center: 370 });
});
