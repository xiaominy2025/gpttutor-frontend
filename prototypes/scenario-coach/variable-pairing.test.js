import assert from 'node:assert/strict';
import test from 'node:test';
import { pairingAction, relatedVariableCells } from './variable-pairing.js';

const location = (cell) => ({ sheet: 'Model', cell });
const sheet = (extra = {}) => ({ name: 'Model', cells: {
  H9: { value: 'Sales demand growth' }, I9: { value: .06 }, J9: { value: .02 },
  B20: { value: 106, formula: '$I$9*100+100' }, ...extra,
} });
const infer = (model, cell, role) => relatedVariableCells([model], location(cell), role, (ref) => model.cells[ref.cell]?.value);

test('finds a unique pair from either direction using a real dependency', () => {
  const model = sheet();
  assert.deepEqual(infer(model, 'H9', 'label'), [location('I9')]);
  assert.deepEqual(infer(model, 'I9', 'variable'), [location('H9')]);
  assert.equal(pairingAction(null, [location('I9')]), 'apply');
});

test('keeps existing mappings and exposes ambiguous candidates without guessing', () => {
  const model = sheet({ B21: { value: 102, formula: '$J$9*100+100' } });
  assert.deepEqual(infer(model, 'H9', 'label'), [location('I9'), location('J9')]);
  assert.equal(pairingAction(location('I9'), infer(model, 'H9', 'label')), 'suggest');
  assert.equal(pairingAction(location('K9'), [location('I9')]), 'suggest');
  assert.equal(pairingAction(location('I9'), [location('I9')]), 'none');
  assert.deepEqual(infer(model, 'J9', 'variable'), []);
});
