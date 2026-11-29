import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorkbookEngine } from './workbook-engine.js';
import { createAnalysis, keyOf } from './mapped-analysis.js';
import { migrateDecision, proposedMapping } from './proposed-decision.js';
import { formatExcelValue } from './excel-display.js';
import { inRectangle } from './grid-selection.js';

const ref = (cell) => ({ sheet: 'Model', cell });
const input = (cell) => ({ input: ref(cell), label: null });
const output = (cell) => ({ cells: [ref(cell)], label: null });
const sheets = [{ name: 'Model', cells: {
  X1: { value: 2 }, X2: { value: 5 }, B1: { value: 3 }, C1: { value: 4 }, D1: { value: 1 },
  B2: { formula: 'X1*B1+C1-D1', value: 9 }, H1: { value: 'Volume assumption' },
} }];
const mapping = {
  variables: [{ ...input('X1'), label: ref('H1') }], inputs: [input('B1'), input('C1')],
  scenarios: [{ sources: { [keyOf(ref('X1'))]: ref('X1') } }, { sources: { [keyOf(ref('X1'))]: ref('X2') } }],
  objective: output('B2'), secondary: [], direction: 'max',
};

test('two controllable inputs jointly define one proposed decision without altering the workbook benchmark', () => {
  const engine = createWorkbookEngine(sheets);
  const analysis = createAnalysis(engine, sheets, mapping);
  assert.equal(analysis.alternatives.length, 1);
  assert.deepEqual(analysis.rows.map((row) => row.entries[0].values[0]), [9, 18]);
  assert.equal(analysis.evaluate(analysis.scenarios[1].values, analysis.alternatives[0], { [keyOf(ref('B1'))]: 2, [keyOf(ref('C1'))]: 8 }).values[0], 17);
  assert.equal(engine.run().get(ref('D1')), 1);
  assert.deepEqual(analysis.rows.map((row) => row.entries[0].values[0]), [9, 18]);
  assert.equal(engine.run().get(ref('X1')), 2);
});

test('workbook evidence selects proposed column and mapped profit difference without hardcoded addresses', () => {
  const differenceSheet = [{ name: 'Model', cells: { X80: { formula: 'Q40-R40' } } }];
  const discovery = { sheet: 'Model', variables: [], scenarios: [], decisions: [
    { cell: 'Q50', label: 'Machines' }, { cell: 'R50', label: 'Machines' }, { cell: 'K12', label: 'Labor hours' },
  ], objective: [{ cells: ['Q40', 'R40'], label: 'Profit' }],
  secondary: [{ cells: ['Q39', 'R39'], label: 'Revenue' }],
  outputs: [{ cells: ['X80'], label: 'Profit change', labelCell: 'W80' }] };
  const next = proposedMapping(discovery, differenceSheet);
  assert.deepEqual(next.inputs.map(({ input }) => input.cell), ['Q50', 'K12']);
  assert.equal(next.objective.cells[0].cell, 'X80');
  assert.equal(next.direction, 'max');
  assert.deepEqual(next.secondary, []);
});

test('legacy migration resolves a user-selected output slot and leaves prior alternatives intact', () => {
  const legacy = { ...mapping, objective: { cells: [ref('B2'), ref('C2')], label: null },
    alternatives: [{ slot: 0, sources: { [keyOf(ref('B1'))]: ref('B1') } },
      { slot: 1, sources: { [keyOf(ref('C1'))]: ref('Z1') } }] };
  const migrated = migrateDecision(legacy, 1);
  assert.deepEqual(migrated.inputs, [input('C1')]);
  assert.equal(migrated.objective.cells[0].cell, 'C2');
  assert.equal(legacy.alternatives[1].sources[keyOf(ref('C1'))].cell, 'Z1');
});

test('range edges and display formats are predictable', () => {
  assert.equal(inRectangle({ table: 'a', row: 1, col: 1 }, { table: 'a', row: 3, col: 3 }, 'a', 1, 2), 'top');
  assert.equal(inRectangle({ table: 'a', row: 1, col: 1 }, { table: 'a', row: 3, col: 3 }, 'a', 2, 2), '');
  assert.equal(formatExcelValue(.06, '0%'), '6%');
  assert.equal(formatExcelValue(-1234.5, '$#,##0.00'), '-$1,234.50');
});
