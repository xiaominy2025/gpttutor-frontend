import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSensitivityContext, economicRelationships, relationshipContradictions } from '../advisor-v071.mjs';
import { cases } from './v070-stage2-holdout.mjs';

const fixture = (id) => cases.find((row) => row.id === id).facts;

test('matched deterioration and least favorable absolute outcome remain distinct', () => {
  const facts = fixture('medical-courier');
  const evidence = economicRelationships(facts);
  assert.deepEqual(evidence.matchedScenarioDecisionEffects.largestDeterioration, {
    scenario: 'Opportunity', original: 270, alternative: 235, alternativeMinusOriginal: -35, objectiveEffect: 'worsens',
  });
  assert.deepEqual(evidence.decisionExtremaComparisonAcrossEvaluatedScenarios.leastFavorable, {
    original: { scenario: 'Stress', value: 24 }, alternative: { scenario: 'Stress', value: 47 },
    alternativeMinusOriginal: 23, objectiveEffect: 'improves',
  });
  assert.deepEqual(relationshipContradictions(facts, 'The alternative worsens the worst-case outcome.'),
    ['The alternative worsens the worst-case outcome']);
  assert.deepEqual(relationshipContradictions(facts, 'Verify whether the alternative worsens the worst-case outcome.'), []);
});

test('direction-aware dominance is scope limited and equality alone does not qualify', () => {
  const original = fixture('printing-shifts');
  const facts = { ...original, outcomes: original.outcomes.map((row) => ({ ...row })) };
  const evidence = economicRelationships(facts);
  assert.deepEqual(evidence.matchedScenarioDecisionEffects.counts, { improves: 1, worsens: 0, unchanged: 2 });
  assert.equal(evidence.matchedScenarioDecisionEffects.alternativeNoWorseAndSometimesBetter, true);
  facts.outcomes[0].alternative = facts.outcomes[0].original;
  assert.equal(economicRelationships(facts).matchedScenarioDecisionEffects.alternativeNoWorseAndSometimesBetter, undefined);
  facts.outcomes[0].alternative += 1;
  assert.equal(relationshipContradictions(facts, 'The alternative is no worse across all evaluated cases.').length, 1);
  delete facts.outcomes[1].alternative;
  assert.equal(economicRelationships(facts).matchedScenarioDecisionEffects, undefined);
});

test('decision extrema compare independently ranked scenarios', () => {
  const input = fixture('port-inspection');
  const facts = { ...input, outcomes: input.outcomes.map((row, index) => ({ ...row, alternative: [100, 250, 110][index] })) };
  const result = economicRelationships(facts).decisionExtremaComparisonAcrossEvaluatedScenarios;
  assert.deepEqual(result.leastFavorable.original, { scenario: 'Stress', value: 430 });
  assert.deepEqual(result.leastFavorable.alternative, { scenario: 'Planning', value: 250 });
  assert.equal(result.leastFavorable.objectiveEffect, 'improves');
});

test('flat segment, tested range and original sensitivity spread have distinct fields', () => {
  const base = fixture('library-HVAC');
  const facts = { ...base, sensitivity: { ...base.sensitivity, range: [.02, .08], flat: [.06, .08], inputFormat: '0%', nextSpread: 46 } };
  const selection = { alternative: 'none', sensitivity: 'ranked', nextUncertainty: null };
  const snapshot = { facts, selection };
  const result = buildSensitivityContext(snapshot, { currentFacts: facts });
  assert.strictEqual(result.validationFacts, facts);
  const { uncertainty } = result.generationContext.discoverInsights;
  assert.deepEqual(uncertainty.testedInputRange.values, [2, 8]);
  assert.deepEqual(uncertainty.limitedMovementRange.values, [6, 8]);
  assert.equal(uncertainty.leadingToNextSampledSpreadRatio, 2);
  assert.equal(result.generationContext.economicRelationships.matchedScenarioDecisionEffects, undefined);
  assert.throws(() => buildSensitivityContext(snapshot, { currentFacts: { ...facts } }), /Current confirmed/);
});
