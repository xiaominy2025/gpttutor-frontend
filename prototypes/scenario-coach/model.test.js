import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { analyze, calculate, equivalent, initialSettings, validateWorkbook } from './model.js';
import { encodeWorkbook, openProject, serializeProject } from './project.js';
import { advisorContext, mockNarrative } from './advisor.js';

const references = JSON.parse((await readFile(new URL('./excel-reference.json', import.meta.url), 'utf8')).replace(/^\uFEFF/, ''));
for (const { name, inputs, values } of references) {
  test(`Excel full rebuild: ${name}`, () => {
    const [B8, B9, B10, B11, C43, D43] = inputs;
    const actual = calculate({ B8, B9, B10, B11 }, { C43, D43 });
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

test('verified project round trip preserves exact workbook bytes and settings', { skip: !process.env.SCENARIO_REFERENCE_WORKBOOK }, async () => {
  const bytes = await readFile(process.env.SCENARIO_REFERENCE_WORKBOOK);
  await validateWorkbook(bytes);
  const file = { name: 'model.xlsx', data: encodeWorkbook(bytes) };
  const settings = { ...initialSettings, alternatives: { C43: 6, D43: 2 } };
  const restored = await openProject(serializeProject(file, settings));
  assert.deepEqual(restored.settings, settings);
  assert.deepEqual(Buffer.from(restored.file.data, 'base64'), bytes);
});

test('mock narrative and bounded data shape omit workbook and formula cells', () => {
  const result = analyze(initialSettings);
  const context = advisorContext(initialSettings, result);
  assert.equal(context.comparisons.length, 3);
  assert.deepEqual(Object.keys(context.comparisons[0]), ['name', 'values', 'winner']);
  assert.deepEqual(mockNarrative(initialSettings, result).map(([heading]) => heading), ['Objectives', 'Analysis', 'Human Judgment']);
});
