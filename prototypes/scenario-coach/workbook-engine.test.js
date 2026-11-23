import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorkbookEngine, validateWorkbookCache } from './workbook-engine.js';
import { createAnalysis, keyOf } from './mapped-analysis.js';
import { checkWorkbook } from './workbook-state.js';

const location = (sheet, cell) => ({ sheet, cell });
const cell = (value, formula) => ({ value, formula });
const sheets = [
  { name: 'Inputs & cases', cells: {
    F2: cell(2), F3: cell(4), F4: cell(7), F6: cell(3), F7: cell(5), F8: cell(8), G4: cell('High'),
  }, names: [{ name: 'Demand', scope: null, target: "'Inputs & cases'!F2" }] },
  { name: 'Store economics', cells: {
    Q20: cell(8, "MIN(Demand,'Inputs & cases'!F6)*4"),
    Q21: cell(6, "SUM('Inputs & cases'!F2:F3)"),
  }, names: [{ name: 'Demand', scope: null, target: "'Inputs & cases'!F2" }] },
];
const demand = location('Inputs & cases', 'F2');
const decision = location('Inputs & cases', 'F6');
const output = location('Store economics', 'Q20');
const indicator = location('Store economics', 'Q21');
const input = (cell) => location('Inputs & cases', cell);

test('worksheet-qualified formulas, named dependency and cross-sheet ranges use editable inputs', () => {
  const engine = createWorkbookEngine(sheets);
  assert.equal(validateWorkbookCache(sheets, engine).get(output), 8);
  assert.equal(engine.run([{ ...demand, value: 6 }]).get(indicator), 10);
  assert.equal(engine.run([{ ...decision, value: 1 }]).get(output), 4);
  assert.throws(() => engine.run([{ ...output, value: 6 }]), /numeric model input/);
  assert.equal(checkWorkbook(sheets, [{ ...output, formula: '=Q21+2' }]).current.get(output), 8);
});

test('several alternatives map to a shared output, with formula indicators kept read-only', () => {
  const mapping = { variables: [{ input: demand }, { input: indicator }],
    inputs: [{ input: decision }], direction: 'max',
    scenarios: [{ name: input('G4'), sources: { [keyOf(demand)]: input('F4') } },
      { sources: { [keyOf(demand)]: input('F3') } }],
    alternatives: ['F6', 'F7', 'F8'].map((key) => ({ slot: 0, sources: { [keyOf(decision)]: input(key) } })),
    objective: { cells: [output] }, secondary: [],
  };
  const analysis = createAnalysis(createWorkbookEngine(sheets), sheets, mapping);
  assert.deepEqual(analysis.rows.map(({ entries }) => entries.map(({ values }) => values[0])), [[12, 20, 28], [12, 16, 16]]);
  assert.deepEqual(analysis.rows[1].preferred, [1, 2]);
  assert.equal(analysis.rows[0].entries[0].indicators[keyOf(indicator)], 11);
  assert.equal(analysis.curves(0).length, 1);
});

test('incompatible structures, invalid caches, unknown references and cycles fail explicitly', () => {
  const fixture = (formula) => [{ name: 'Tab', cells: { A1: cell(1, formula) } }];
  assert.throws(() => validateWorkbookCache(fixture('2')), /cached value.*Tab!A1/);
  assert.throws(() => createWorkbookEngine(fixture('AVERAGE(1,2)')), /Unsupported function AVERAGE/);
  assert.throws(() => createWorkbookEngine(fixture('[Remote.xlsx]Model!A1')), /Unsupported formula/);
  assert.throws(() => createWorkbookEngine(fixture('A1+1')).run(), /Circular reference/);
  assert.throws(() => createWorkbookEngine(fixture('Missing!A1+1')).run(), /Unknown worksheet/);
});
