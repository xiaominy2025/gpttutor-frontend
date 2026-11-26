import { createWorkbookEngine } from '../workbook-engine.js';

export function benchmarkModel(branchesPerSheet) {
  const input = { sheet: 'Inputs', cell: 'A1' };
  const output = { sheet: 'Inputs', cell: 'B1' };
  const branches = Array.from({ length: 5 }, (_, i) => {
    const name = 'Business ' + (i + 1);
    const cells = {};
    for (let row = 1; row <= branchesPerSheet; row++) {
      cells['A' + row] = { formula: 'MIN(125,Inputs!A1+' + row + ')' };
      cells['B' + row] = { formula: 'A' + row + '*3-5' };
    }
    cells.C1 = { formula: 'SUM(B1:B' + branchesPerSheet + ')' };
    return { name, cells };
  });
  const total = branches.map(({ name }) => "'" + name + "'!C1").join('+');
  return { input, output, branchesPerSheet, sheets: [{ name: input.sheet, cells: {
    A1: { value: 8 }, B1: { formula: total },
  } }, ...branches] };
}

export function measure(model, count) {
  const start = performance.now();
  const engine = createWorkbookEngine(model.sheets);
  const compileMs = performance.now() - start;
  const { input, output, branchesPerSheet } = model;
  // Validate the same operations independently for all 20 deterministic input values.
  const expected = Array.from({ length: 20 }, (_, value) => 5 * Array.from(
    { length: branchesPerSheet }, (_, i) => 3 * Math.min(125, value + i + 1) - 5,
  ).reduce((sum, row) => sum + row, 0));
  const evaluate = (i) => {
    const value = i % expected.length;
    const result = engine.run([{ ...input, value }]).get(output);
    if (result !== expected[value]) throw Error('Incorrect benchmark result for input ' + value);
    return result;
  };
  for (let i = 0; i < 30; i++) evaluate(i);
  const recalculation = performance.now();
  for (let i = 0; i < count; i++) evaluate(i);
  return { formulas: engine.formulaKeys.length, compileMs, recalculationMs: performance.now() - recalculation };
}
