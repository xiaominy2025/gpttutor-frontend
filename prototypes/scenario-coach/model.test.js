import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { analyze, calculate, equivalent, initialSettings, validateWorkbook } from './model.js';
import { encodeWorkbook, openProject, serializeProject } from './project.js';
import { advisorContext, mockNarrative } from './advisor.js';
import { explore } from './exploration.js';

const references = JSON.parse((await readFile(new URL('./excel-reference.json', import.meta.url), 'utf8')).replace(/^\uFEFF/, ''));
for (const { name, inputs, values, edits } of references) {
  test(`Excel full rebuild: ${name}`, () => {
    const [B8, B9, B10, B11, C43, D43] = inputs;
    const actual = calculate({ B8, B9, B10, B11 }, { C43, D43 }, edits);
    assert.equal(Object.keys(values).length, 45);
    for (const [cell, expected] of Object.entries(values)) {
      if (typeof expected === 'number') assert.ok(equivalent(actual[cell], expected), `${cell}: ${actual[cell]} vs ${expected}`);
      else assert.equal(actual[cell], expected, cell);
    }
  });
}

test('sensitivity endpoints and crossover agree with Excel; preference reverses across the root', () => {
  const result = analyze(initialSettings);
  assert.deepEqual(result.rows.map((row) => row.winner), ['C', 'D', 'C']);
  assert.equal(result.crossovers.length, 1);
  assert.ok(equivalent(result.crossovers[0], 0.04));
  const excel = (name) => references.find((row) => row.name === name).values;
  for (const [cell, name] of [['B8', 'Demand'], ['B9', 'Price'], ['B10', 'Variable cost'], ['B11', 'Fixed cost']]) {
    const sensitivity = result.sensitivity.find((row) => row.cell === cell);
    for (const [output, endpoint] of [['start', 'low'], ['end', 'high']]) {
      const expected = excel(name + ' ' + endpoint);
      assert.ok(equivalent(sensitivity[output][0], expected.C39));
      assert.ok(equivalent(sensitivity[output][1], expected.D39));
    }
  }
  assert.ok(excel('Crossover below').C39 < excel('Crossover below').D39);
  assert.ok(excel('Crossover above').C39 > excel('Crossover above').D39);
  assert.ok(equivalent(excel('Demand crossover').C39, excel('Demand crossover').D39));
});

test('tie plateaus, minimization and invalid settings', () => {
  const s = { ...initialSettings, objective: '22', secondary: [], alternatives: { C43: 2, D43: 2 } };
  assert.deepEqual(analyze(s).tieIntervals, [[0, .12]]);
  assert.deepEqual(analyze({ ...initialSettings, direction: 'min' }).rows.map((r) => r.winner), ['D', 'C', 'D']);
  assert.throws(() => analyze({ ...s, alternatives: { C43: 1.5, D43: 0 } }), /whole number/);
  assert.throws(() => analyze({ ...s, scenarios: [{ ...s.scenarios[0], B8: '' }] }), /Scenario changes/);
});

test('project validates before restore and rejects unsupported bytes', async () => {
  await assert.rejects(openProject('{}'), /valid Scenario/);
  await assert.rejects(openProject(serializeProject({ name: 'other.xlsx', data: 'AA==' }, initialSettings)), /Unsupported workbook/);
  await assert.rejects(validateWorkbook(new Uint8Array(2_000_001)), /2 MB/);
});

test('worksheet-mapped drafts can retain blank input rows and scenario review on reopen', async () => {
  const workspace = { confirmed: false, edits: [], review: ['scenarios:2:4'], mapping: {
    direction: 'max', variables: [{ input: null, label: null }], inputs: [{ input: null, label: null }],
    scenarios: [{ name: null, sources: {} }], objective: { cells: [] }, secondary: [],
  } };
  const project = { application: 'engent-labs-scenario-coach', version: 3, file: { name: 'draft.xlsx', data: 'AA==' }, workspace };
  assert.deepEqual((await openProject(JSON.stringify(project))).workspace, workspace);
  workspace.managementActions = 'Track orders.\n=This stays text.';
  assert.equal((await openProject(JSON.stringify(project))).workspace.managementActions, workspace.managementActions);
  workspace.managementActions = {};
  await assert.rejects(openProject(JSON.stringify(project)), /valid worksheet-mapped project/);
  delete workspace.managementActions;
  workspace.confirmed = true;
  await assert.rejects(openProject(JSON.stringify(project)), /valid worksheet-mapped project/);
});

test('verified project round trip preserves exact workbook bytes and settings', { skip: !process.env.SCENARIO_REFERENCE_WORKBOOK }, async () => {
  const bytes = await readFile(process.env.SCENARIO_REFERENCE_WORKBOOK);
  await validateWorkbook(bytes);
  const file = { name: 'model.xlsx', data: encodeWorkbook(bytes) };
  const settings = { ...initialSettings, alternatives: { C43: 6, D43: 2 },
    modelEdits: { C35: '=B35*(1+B11)+10000', B18: 260 } };
  const restored = await openProject(serializeProject(file, settings));
  assert.deepEqual(restored.settings, settings);
  assert.deepEqual(Buffer.from(restored.file.data, 'base64'), bytes);
});

test('exploration uses scenario bounds, verifies crossover and separates individual and gap effects', () => {
  const curves = explore(initialSettings);
  const demand = curves.find(({ cell }) => cell === 'B8');
  assert.deepEqual([demand.low, demand.high], [.02, .08]);
  assert.equal(demand.crossovers.length, 1);
  assert.ok(equivalent(demand.crossovers[0], .04));
  assert.equal(demand.impact[1], 0);
  assert.ok(demand.impact[0] > 0 && demand.gapImpact > 0);
  const fixed = curves.find(({ cell }) => cell === 'B11');
  assert.ok(fixed.impact[1] > fixed.gapImpact);
  assert.deepEqual(explore({ ...initialSettings, scenarios: [initialSettings.scenarios[0]] })
    .map((curve) => curve.points.length), [1, 1, 1, 1]);
});

test('formula changes recalculate dependents with validation and suppress unsupported crossover claims', () => {
  const next = { ...initialSettings, modelEdits: { C35: '=SUM(B35, 10000) * (1 + B11)' } };
  const updated = analyze(next);
  assert.ok(equivalent(updated.rows[0].cells.D35, updated.rows[0].cells.C35 * 1.02));
  assert.ok(explore(next).every((curve) => !curve.crossovers.length));
  for (const [formula, message] of [
    ['=C35+1', /Circular formula/],
    ['=A1', /Unsupported reference/],
    ['=INDIRECT("B35")', /Unsupported formula/],
    ['=B35 / 0', /Invalid calculation/],
    ['=1 2', /Unexpected/],
  ]) assert.throws(() => analyze({ ...next, modelEdits: { C35: formula } }), message);
});

test('mock narrative and bounded data shape omit workbook and formula cells', () => {
  const result = analyze(initialSettings);
  const context = advisorContext(initialSettings, result);
  assert.equal(context.comparisons.length, 3);
  assert.deepEqual(Object.keys(context.comparisons[0]), ['name', 'values', 'winner']);
  assert.deepEqual(mockNarrative(initialSettings, result).map(([heading]) => heading), ['Objectives', 'Analysis', 'Human Judgment']);
});
