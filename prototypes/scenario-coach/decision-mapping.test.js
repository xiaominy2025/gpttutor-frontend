import assert from 'node:assert/strict';
import test from 'node:test';
import { addAlternative, decisionRows, removeAlternative } from './decision-mapping.js';

const ref = (cell) => ({ sheet: 'Model', cell });
const control = (cell, label) => ({ input: ref(cell), label: ref(label) });
const alternative = (cell, slot) => ({ slot, sources: { [JSON.stringify(['Model', cell])]: ref(cell) } });
const mapping = {
  inputs: [control('C43', 'C42'), control('D43', 'D42')],
  alternatives: [alternative('C43', 0), alternative('D43', 1)],
  objective: { cells: [ref('C39'), ref('D39')] },
  secondary: [{ cells: [ref('C19'), ref('D19')] }, { cells: [ref('B39')] }],
};
test('one logical decision row preserves distinct workbook inputs for parallel alternatives', () => {
  assert.deepEqual(decisionRows(mapping, () => 'Additional machines').map(({ indices }) => indices), [[0, 1]]);
  assert.equal(decisionRows(mapping, ({ cell }) => cell).length, 2);
  assert.equal(decisionRows({ ...mapping, objective: { cells: [ref('B39')] } }, () => 'Additional machines').length, 2);
});
test('alternative changes retain paired output alignment and leave shared results alone', () => {
  assert.equal(addAlternative(mapping).alternatives[2].slot, 2);
  const removed = removeAlternative(mapping, 0);
  assert.equal(removed.alternatives[0].slot, 0);
  assert.deepEqual(removed.objective.cells, [ref('D39')]);
  assert.equal(removed.objective.paired, true);
  assert.deepEqual(removed.secondary[1].cells, [ref('B39')]);
  assert.equal(addAlternative(removed).alternatives[1].slot, 1);
});
