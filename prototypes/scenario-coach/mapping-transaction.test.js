import assert from 'node:assert/strict';
import test from 'node:test';
import { keyOf } from './mapped-analysis.js';
import { replaceInputs, trackPrimary } from './mapping-transaction.js';

const ref = (cell) => ({ sheet: 'Model', cell });
const a = ref('B9'), b = ref('B10'), c = ref('B11');
const source = { [keyOf(a)]: ref('E9'), [keyOf(b)]: ref('E10') };
const mapping = { variables: [{ input: a }, { input: b }], inputs: [], scenarios: [{ sources: source }] };
const move = (index, ref) => ({ group: 'variables', index, ref });

test('input remapping validates final occupancy and carries scenario sources through shifts and swaps', () => {
  for (const [first, second] of [[b, c], [b, a]]) {
    const result = replaceInputs(mapping, [move(0, first), move(1, second)]);
    assert.deepEqual(result.variables.map(({ input }) => input), [first, second]);
    assert.deepEqual(result.scenarios[0].sources, {
      [keyOf(first)]: ref('E9'), [keyOf(second)]: ref('E10'),
    });
  }
  assert.throws(() => replaceInputs(mapping, [move(0, b)]), /duplicate Excel input/);
  assert.deepEqual(mapping.scenarios[0].sources, source);
  assert.deepEqual(mapping.variables.map(({ input }) => input), [a, b]);
});

test('objective remapping requires a fresh primary choice after either reference changes', () => {
  const before = { objective: { label: a, cells: [b] }, primaryChosen: true };
  assert.equal(trackPrimary(before, { ...before }, false).primaryChosen, true);
  assert.equal(trackPrimary(before, { objective: { label: a, cells: [c] } }, true).primaryChosen, false);
  assert.equal(trackPrimary(before, { objective: { label: c, cells: [b] } }, true).primaryChosen, false);
});
