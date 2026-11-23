import assert from 'node:assert/strict';
import test from 'node:test';
import { planRelatedMappings, relatedCells } from './variable-pairing.js';

const ref = (cell) => ({ sheet: 'Model', cell });
const model = { name: 'Model', cells: {
  H9: { value: 'Demand growth' }, I9: { value: .06 },
  C42: { value: 'Additional machines' }, C43: { value: 4 },
  C47: { value: 45, formula: 'C39-D39' }, D47: { value: 'Profit change' },
  C39: { value: 50, formula: 'I9*100+C43' }, D39: { value: 5 },
} };
const resolve = ({ cell }) => model.cells[cell]?.value;
const infer = (cell, role, group) => relatedCells([model], ref(cell), role, group, resolve);

test('uses nearby labels and dependencies in both directions in all three sections', () => {
  for (const [label, numeric, group] of [['H9', 'I9', 'variables'], ['C42', 'C43', 'inputs'], ['D47', 'C47', 'outputs']]) {
    assert.deepEqual(infer(label, 'label', group), [ref(numeric)]);
    assert.deepEqual(infer(numeric, 'input', group), [ref(label)]);
  }
});

test('preserves correct and explicitly mapped counterparts and proposes changes without applying them', () => {
  const mapping = { variables: [{ input: ref('I9'), label: ref('H9') }], inputs: [], objective: {}, secondary: [] };
  const patch = (prior, label) => ({ ...prior, variables: [{ ...prior.variables[0], label }] });
  const selected = { target: { id: 'input', pairing: { id: 'label', group: 'variables', index: 0, role: 'input', patch } }, ref: ref('I9') };
  assert.deepEqual(planRelatedMappings([selected], mapping, [model], resolve).suggestions, []);
  const changed = { ...mapping, variables: [{ input: ref('I9'), label: null }] };
  const plan = planRelatedMappings([selected], changed, [model], resolve);
  assert.deepEqual(plan.review, ['label']);
  assert.equal(plan.suggestions[0].ref.cell, 'H9');
  assert.equal(changed.variables[0].label, null);
  const explicit = { target: { id: 'label' }, ref: ref('H9') };
  assert.equal(planRelatedMappings([selected, explicit], changed, [model], resolve).suggestions.length, 0);
});

test('equally plausible labels remain a manual review', () => {
  const other = { ...model, cells: { ...model.cells, J9: { value: 'Other description' } } };
  assert.equal(relatedCells([other], ref('I9'), 'input', 'variables', ({ cell }) => other.cells[cell]?.value).length, 2);
});
