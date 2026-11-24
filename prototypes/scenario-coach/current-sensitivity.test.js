import assert from 'node:assert/strict';
import test from 'node:test';
import { sensitivitySampler } from './current-sensitivity.js';
import { createWorkbookEngine } from './workbook-engine.js';
import { AnalysisEvaluationError, createAnalysis, keyOf } from './mapped-analysis.js';

test('samples a nonlinear hump, ranks impact, and reuses curves when only their swept variable changes', () => {
  const variables = [{ key: 'x' }, { key: 'y' }, { key: 'z' }];
  const analysis = { variables, scenarios: [{ title: 'Low', values: { x: 0, y: 0, z: 0 } },
    { title: 'High', values: { x: 1, y: 1, z: 1 } }], alternatives: [{}],
    evaluate: ({ x, y }) => ({ values: [4 * x * (1 - x) + y / 2 - .25] }),
  };
  const sampler = sensitivitySampler(analysis);
  const baseline = { x: .25, y: .5, z: .5 };
  const [first, second, third] = sampler.rank(baseline);
  assert.deepEqual([first, second, third].map(({ spread }) => spread), [1, .5, 0]);
  assert.equal(first.points.find(({ x }) => x === .5).y, 1);
  assert.equal(first.references[1].y, 0);
  assert.equal(sampler.sample(variables[0], { ...baseline, x: .75 }), first);
  assert.equal(sampler.sample(variables[0], { ...baseline, y: 0 }).max, .75);
});

test('workbook formulas preserve a capacity plateau and a secondary linear impact', () => {
  const ref = (cell) => ({ sheet: 'Model', cell });
  const inputs = [ref('B1'), ref('B2')];
  const cells = { B1: { value: 3 }, B2: { value: 2 }, B3: { value: 1 },
    C1: { value: 0 }, D1: { value: 10 }, C2: { value: 1 }, D2: { value: 3 },
    E1: { value: 3, formula: 'MIN(B1,5)*B2-3*B3' } };
  const sheets = [{ name: 'Model', cells }];
  const analysis = createAnalysis(createWorkbookEngine(sheets), sheets, {
    direction: 'max', variables: inputs.map((input) => ({ input })), inputs: [{ input: ref('B3') }],
    scenarios: ['C', 'D'].map((column) => ({ sources: Object.fromEntries(inputs.map((input, i) => [keyOf(input), ref(column + (i + 1))])) })),
    objective: { cells: [ref('E1')] }, secondary: [],
  });
  assert.deepEqual(Object.values(analysis.confirmedInputs), [3, 2]);
  const [capacity, price] = sensitivitySampler(analysis).rank(analysis.confirmedInputs);
  assert.deepEqual([capacity.spread, price.spread], [10, 6]);
  assert.equal(capacity.points.find(({ x }) => x === 5).y, capacity.points.at(-1).y);
  assert.equal(capacity.points.find(({ x }) => x === 2.5).y, 2);
});

test('numerical evaluation errors are distinct from invalid output mappings', () => {
  const ref = (cell) => ({ sheet: 'Model', cell });
  const input = ref('B1');
  const cells = { B1: { value: 1 }, B2: { value: 1 }, C1: { value: 0 },
    E1: { value: 1, formula: 'B2/B1' }, E2: { value: 'Input text' } };
  const mapping = { direction: 'max', variables: [{ input }], inputs: [{ input: ref('B2') }],
    scenarios: [{ sources: { [keyOf(input)]: ref('C1') } }], objective: { cells: [ref('E1')] }, secondary: [] };
  const run = (data, setup) => {
    const sheets = [{ name: 'Model', cells: data }];
    return createAnalysis(createWorkbookEngine(sheets), sheets, setup);
  };
  assert.throws(() => run(cells, mapping), AnalysisEvaluationError);
  assert.throws(() => run({ ...cells, B1: { value: 0 } }, mapping), AnalysisEvaluationError);
  assert.throws(() => run(cells, { ...mapping, objective: { cells: [ref('E2')] } }),
    (error) => !(error instanceof AnalysisEvaluationError) && /numerical value/.test(error.message));
});
