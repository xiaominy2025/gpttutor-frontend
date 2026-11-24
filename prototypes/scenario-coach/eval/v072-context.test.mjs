import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimingContext, timingContradictions, timingPrompt } from '../advisor-v072.mjs';
import { cases } from './v071-holdout.mjs';

const facts = cases.find(({ id }) => id === 'water-pump').facts;
const snapshot = { facts, selection: { sensitivity: 'ranked', alternative: 'user_selected', nextUncertainty: null } };

test('cost and profit retain opposite arithmetic signs around the same reference', () => {
  for (const direction of ['min', 'max']) {
    const input = { ...snapshot, facts: { ...facts, direction } };
    const { generationContext, validationFacts } = buildTimingContext(input, { currentFacts: input.facts });
    const exposure = generationContext.economicRelationships.originalScenarioExposureRelativeToReference;
    assert.deepEqual(exposure.downside, direction === 'min' ? ['Stress', 46] : ['Opportunity', -32]);
    assert.deepEqual(exposure.upside, direction === 'min' ? ['Opportunity', -32] : ['Stress', 46]);
    assert.strictEqual(validationFacts, input.facts);
  }
});

test('water-pump reversal and paraphrases are rejected without rejecting valid cost comparisons', () => {
  for (const draft of [
    'The downside-heavy Planning exposure—46 below versus 32 above the reference of 144—supports taking the downside seriously.',
    'Relative to the baseline, costs show 46 lower than it and 32 higher than it.',
    'The downside exposure is 46 below the reference.',
    'Relative to the reference, 32 above and 46 below is the pattern.',
  ]) assert.ok(timingContradictions(facts, draft).length, draft);
  for (const draft of [
    'The exposure is 46 above versus 32 below the reference.',
    'Check whether 46 below versus 32 above the reference is possible in a new scenario.',
    'The sensitivity span is 46 below and 32 above the reference in a hypothetical model, if those inputs apply.',
  ]) assert.deepEqual(timingContradictions(facts, draft), [], draft);
});

test('timing is supplied by the user or remains unspecified', () => {
  const empty = buildTimingContext(snapshot, { currentFacts: facts }).generationContext;
  assert.equal(empty.userSuppliedConstraintsAndObjectives, undefined);
  const businessContext = 'The original investment is already installed. Future shifts can change monthly.';
  const filled = buildTimingContext(snapshot, { currentFacts: facts, businessContext }).generationContext;
  assert.equal(filled.userSuppliedConstraintsAndObjectives, businessContext);
  assert.deepEqual(filled.economicRelationships, empty.economicRelationships);
  assert.match(timingPrompt, /still-adjustable/);
  assert.match(timingPrompt, /break-even for reassessment, not as an action rule/);
  assert.throws(() => buildTimingContext(snapshot, { currentFacts: { ...facts } }), /Current confirmed/);
});

test('a claimed baseline break-even needs calculated support', () => {
  assert.deepEqual(timingContradictions(facts, 'The break-even point can help frame that reassessment.'), ['The break-even point']);
  assert.deepEqual(timingContradictions(facts, 'Calculate the break-even point at the new operating level.'), []);
  const measured = { ...facts, zeroIsMeaningful: true, sensitivity: { ...facts.sensitivity, crossings: [50] } };
  assert.deepEqual(timingContradictions(measured, 'The baseline break-even point is 50.'), []);
});
