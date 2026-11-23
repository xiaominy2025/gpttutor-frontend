import assert from 'node:assert/strict';
import test from 'node:test';
import { discover } from './discovery.js';
import { confirmDiscoveredSetup, reviewConfirmedSetup } from './discovery-setup.js';
import { initialSettings } from './model.js';

const text = (value) => ({ value });
const input = (value, format) => ({ value, format });
const formula = (value, formula) => ({ value, formula });
const warehouse = [
  { name: 'Warehouse estimate', names: [{ name: 'Demand_Growth', target: "'Warehouse estimate'!$F$12", scope: null }],
    cells: {
      E12: text('Demand growth'), F12: input(.08, '0.0%'),
      E16: text('Order quantity'), F16: input(200), H16: input(400),
      E28: text('Total profit'), F28: formula(3300, 'F16*(1+Demand_Growth)'), H28: formula(5200, 'H16*(1+Demand_Growth)'),
      E29: text('Total cost'), F29: formula(1300, 'F16*3'), H29: formula(2200, 'H16*3'),
    } },
  { name: 'Assumption cases', cells: {
    E4: text('Baseline'), G4: text('Downside'), D5: text('Demand growth'), E5: input(.08), G5: input(-.05),
  } },
];

test('discovers shifted cells, named dependency, decision columns and a separate scenario table', () => {
  const setup = discover(warehouse);
  assert.equal(setup.sheet, 'Warehouse estimate');
  assert.deepEqual(setup.variables.map((item) => item.cell), ['F12']);
  assert.match(setup.variables[0].reason, /Percentage format.*Demand_Growth/);
  assert.deepEqual(setup.decisions.map(({ cell, value }) => [cell, value]), [['F16', 200], ['H16', 400]]);
  assert.deepEqual(setup.objective[0].cells, ['F28', 'H28']);
  assert.deepEqual(setup.secondary[0].cells, ['F29', 'H29']);
  assert.deepEqual(setup.scenarios.map(({ name, values }) => [name, values.F12]), [['Baseline', .08], ['Downside', -.05]]);
  assert.throws(() => confirmDiscoveredSetup(setup, setup.sheet), /validated/);
});

test('Scenario Manager metadata takes precedence and non-existent references are ignored', () => {
  const model = { ...warehouse[0], scenarios: [{ name: 'Supply disruption', values: { F12: -.2 } }] };
  const setup = discover([model, warehouse[1]]);
  assert.deepEqual(setup.scenarios.map(({ name }) => name), ['Supply disruption']);
  assert.match(setup.variables[0].reason, /Scenario Manager/);
  assert.throws(() => discover([{ name: 'No model', cells: { G1: input(1) } }]), /No worksheet/);
});

test('confirmed setup supports editing a subset, named scenarios, objective and decision values', () => {
  const draft = reviewConfirmedSetup(initialSettings, 'Capital planning economic model');
  draft.variables = draft.variables.slice(0, 2);
  draft.decisions[0].value = 6;
  draft.scenarios[0].name = 'Edited likely';
  draft.objective = [{ label: 'Total cost', cells: ['D38', 'C38'] }];
  draft.secondary = [{ label: 'Operating profit', cells: ['C39', 'D39'] }];
  const next = confirmDiscoveredSetup(draft, draft.sheet);
  assert.deepEqual(next.confirmedSetup.variables.map(({ cell }) => cell), ['B8', 'B9']);
  assert.equal(next.direction, 'min');
  assert.equal(next.scenarios[0].name, 'Edited likely');
  assert.equal(next.alternatives.C43, 6);
  draft.objective[0].cells.pop();
  assert.throws(() => confirmDiscoveredSetup(draft, draft.sheet), /both validated comparison cells/);
});
