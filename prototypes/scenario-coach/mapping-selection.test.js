import assert from 'node:assert/strict';
import test from 'node:test';
import { matchMappingCells } from './mapping-selection.js';

const target = (row, col, type = 'numeric', table = 'scenarios') => ({ id: row + ':' + col, row, col, table, type });
const ref = (cell, sheet = 'Model') => ({ cell, sheet });

test('a contiguous column maps in worksheet order regardless of selection direction', () => {
  const cells = [target(3, 2), target(1, 2), target(2, 2)];
  const refs = ['E8', 'E6', 'E7'].map((cell) => ref(cell));
  assert.deepEqual(matchMappingCells(cells, refs).map(({ target, ref }) => [target.row, ref.cell]),
    [[1, 'E6'], [2, 'E7'], [3, 'E8']]);
});

test('rejects mismatched selection shapes, gaps, mixed roles, and mixed sheets', () => {
  const cells = [target(1, 2), target(2, 2)];
  assert.throws(() => matchMappingCells(cells, [ref('A1')]), /same number/);
  assert.throws(() => matchMappingCells(cells, [ref('A1'), ref('B1')]), /same shape/);
  assert.throws(() => matchMappingCells(cells, [ref('A1'), ref('A3')]), /contiguous/);
  assert.throws(() => matchMappingCells(cells, [ref('A1'), ref('A2', 'Other')]), /one Excel worksheet/);
  assert.throws(() => matchMappingCells([target(1, 1, 'variable'), target(1, 2)], [ref('A1'), ref('B1')]), /one type/);
});

test('ordered batch remapping pairs disjoint, sheet-qualified sources in selection order', () => {
  const targets = [target(3), target(1)];
  const refs = [{ sheet: 'Summary', cell: 'A8' }, { sheet: 'Model', cell: 'B2' }];
  assert.throws(() => matchMappingCells(targets, refs), /one Excel worksheet/);
  assert.deepEqual(matchMappingCells(targets, refs, { ordered: true }),
    [{ target: targets[0], ref: refs[0] }, { target: targets[1], ref: refs[1] }]);
  assert.throws(() => matchMappingCells(targets, [refs[0], refs[0]], { ordered: true }), /distinct/);
  assert.throws(() => matchMappingCells(targets, refs.slice(1), { ordered: true }), /same number/);
  assert.throws(() => matchMappingCells([{ ...targets[0], type: 'label' }, targets[1]], refs, { ordered: true }),
    /one type/);
});
