import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directionEvidence } from '../advisor-direction-evidence.mjs';
import { advisorEvidence, checkEvidenceClaims } from '../advisor-evidence.mjs';
import { developmentFixtures } from './v066-cases.mjs';
import { cases } from './cases.mjs';

const supplier = developmentFixtures.find(({ id }) => id === 'supplier').facts;

test('supplier cost facts name the direction and explicitly resolve the three effects', () => {
  const { calculated } = directionEvidence(supplier, 'Qualification is required.');
  assert.equal(calculated.objective.preference, 'minimize');
  assert.equal(calculated.userAlternative.source, 'user_selected');
  assert.deepEqual(calculated.userAlternative.comparisons, [
    ['Adverse', 72, 87, 15, 'worsens'],
    ['Reference', 98, 105, 7, 'worsens'],
    ['Favorable', 190, 146, -44, 'improves'],
  ]);
});

test('the same numeric changes reverse preference for maximization and preserve zero', () => {
  const facts = { ...supplier, direction: 'max',
    outcomes: supplier.outcomes.map((row, i) => i === 0 ? { ...row, alternative: row.original } : row) };
  assert.deepEqual(directionEvidence(facts, '').calculated.userAlternative.comparisons.map((row) => row.slice(-2)),
    [[0, 'unchanged'], [7, 'improves'], [-44, 'worsens']]);
  assert.deepEqual(directionEvidence({ ...facts, direction: null }, '').calculated.userAlternative.comparisons.map((row) => row.at(-1)),
    ['unspecified', 'unspecified', 'unspecified']);
});

test('permanent supplier assertions detect generation reversals and leave the correct adverse statement unflagged', () => {
  const audit = checkEvidenceClaims(advisorEvidence(supplier, ''),
    'The alternative improves operating cost by 7 in the reference scenario, but is worse by 15 in the adverse scenario; it is also worse by 44 in the favorable scenario.');
  assert.deepEqual(audit.scopeReview.map(({ observed, expected }) => [observed, expected]), [[7, -7], [-44, 44]]);
});

test('automatic comparisons are labeled as extrema rather than presented as scenario-paired outcomes', () => {
  const { facts } = cases.find(({ id }) => id === 'capacity-asymmetric');
  const { calculated } = directionEvidence(facts, '');
  assert.equal(calculated.userAlternative, undefined);
  assert.equal(calculated.automaticProbe.source, 'automatic_screen');
  assert.deepEqual(calculated.automaticProbe.worstOutcome, [-1200000, 0, 1200000, 'improves']);
  assert.deepEqual(calculated.automaticProbe.bestOutcome, [900000, 550000, -350000, 'worsens']);
  assert.equal(directionEvidence({ ...facts, exploration: null }, '').calculated.automaticProbe, undefined);
});
