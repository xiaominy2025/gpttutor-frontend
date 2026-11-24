import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advisorContradictions } from '../advisor-factual-checks.mjs';
import { semanticEvidence } from '../advisor-v0693.mjs';
import { cases } from './v0692-holdout.mjs';
import { cases as fixtures } from './cases.mjs';
import { developmentFixtures } from './v066-cases.mjs';

test('Pumping Station contains one controllable decision and three conditions', () => {
  const { facts } = cases.find(({ id }) => id === 'pumping-station');
  const evidence = semanticEvidence(facts, '');
  assert.deepEqual(evidence.scenarios, ['Stress', 'Planning', 'Opportunity']);
  assert.equal(evidence.controllableDecisions.original[0].variable, 'Pumps enabled');
  assert.equal(evidence.controllableDecisions.original[0].format, 'unknown');
  assert.equal(evidence.controllableDecisions.userSelected, null);
  assert.equal(evidence.controllableDecisions.automaticScreen, null);
  assert.equal(evidence.uncertaintyConditions.variable, 'Demand peaks');
  const bad = 'The comparison supports choosing Opportunity only if management’s objective is the stated energy cost and that scenario is an available, feasible choice.';
  assert.equal(advisorContradictions(facts, bad).length, 1);
  assert.deepEqual(advisorContradictions(facts, 'Choose the Opportunity scenario as the planning assumption.'), []);
  assert.deepEqual(advisorContradictions(facts, 'If Opportunity conditions arise, revisit pump capacity.'), []);
});

test('the user-selected choice and automatic capacity screen carry different scopes', () => {
  const supplier = developmentFixtures.find(({ id }) => id === 'supplier').facts;
  const selected = semanticEvidence(supplier, '');
  assert.equal(selected.controllableDecisions.userSelected.scope, 'complete scenarios');
  assert.deepEqual(selected.calculatedOutcomes.userSelected.comparisons[1], ['Reference', 98, 105, 7, 'worsens']);
  const { facts } = fixtures.find(({ id }) => id === 'capacity-asymmetric');
  const screen = semanticEvidence(facts, '');
  assert.equal(screen.controllableDecisions.userSelected, null);
  assert.match(screen.controllableDecisions.automaticScreen.scope, /not user-selected/);
  assert.deepEqual(screen.calculatedOutcomes.automaticScreen.worstOutcome, [-1200000, 0, 1200000, 'improves']);
});
