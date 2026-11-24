import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildAdvisorContext } from '../advisor-context.mjs';
import { advisorEvidence } from '../advisor-evidence.mjs';
import { developmentFixtures } from './v066-cases.mjs';
import { cases } from './cases.mjs';
import { cases as prior } from './v0692-holdout.mjs';

const fixture = (id) => [...developmentFixtures, ...cases, ...prior].find((item) => item.id === id);
function snapshot(id, selection = {}) {
  const { facts: source } = fixture(id);
  const facts = { ...source, exposure: advisorEvidence(source, '').calculated.referenceExposure ?? null };
  return { facts, selection: { sensitivity: facts.sensitivity ? 'ranked' : 'unavailable',
    alternative: facts.alternative ? 'user_selected' : 'none', ...selection } };
}
const build = (insights, businessContext) => buildAdvisorContext(insights, { currentFacts: insights.facts, businessContext });

test('selection keeps cost direction, unknown units and meaningful supplier comparison without forwarding the table', () => {
  const insights = snapshot('supplier');
  const { generationContext, validationFacts } = build(insights, 'Qualification is required.');
  assert.equal(validationFacts, insights.facts);
  assert.equal(generationContext.objective.direction, 'minimize');
  assert.equal(generationContext.controllableDecisions[0].unit, 'unknown');
  assert.equal(generationContext.businessContext, 'Qualification is required.');
  assert.deepEqual(generationContext.discoverInsights.evaluatedAlternative.keyCases, {
    mostImproved: 'Favorable', mostWorsened: 'Adverse', reference: { scenario: 'Reference', effect: 'worsens' },
  });
  assert.equal(generationContext.discoverInsights.evaluatedAlternative.testedTradeoff, 'largest improvement exceeds largest deterioration');
  assert.ok(!Object.hasOwn(generationContext, 'validationFacts'));
  assert.ok(!JSON.stringify(generationContext).includes('"outcomes"'));
});

test('an automatic screen preserves extrema and a scoped break-even value', () => {
  const insights = snapshot('capacity-asymmetric', { alternative: 'automatic_screen' });
  insights.facts.sensitivity = { ...insights.facts.sensitivity, crossings: [.04] };
  const { generationContext: { discoverInsights } } = build(insights, '');
  assert.equal(discoverInsights.evaluatedAlternative.source, 'automatic_screen');
  assert.equal(discoverInsights.evaluatedAlternative.leastFavorableOutcome, 'improves');
  assert.equal(discoverInsights.evaluatedAlternative.mostFavorableOutcome, 'worsens');
  assert.deepEqual(discoverInsights.uncertainty.approximateBreakEven, { values: [4], unit: '%' });
  assert.match(discoverInsights.uncertainty.scope, /confirmed baseline/);
});

test('multiple influential uncertainties and small sampled sensitivity stay range-scoped', () => {
  const multiple = snapshot('multiple', { nextUncertainty: 'Delivery delay' });
  multiple.facts.sensitivity = { ...multiple.facts.sensitivity, dominant: false };
  assert.deepEqual(build(multiple).generationContext.discoverInsights.uncertainty.influential, ['Retention', 'Delivery delay']);
  const low = build(snapshot('microfilm')).generationContext.discoverInsights.uncertainty;
  assert.match(low.status, /small sampled movement/);
  assert.match(low.scope, /one input at a time/);
});

test('no comparison and missing strategy remain absent, with no scenario presented as a decision', () => {
  const insight = snapshot('pumping-station');
  const { generationContext } = build(insight, ' ');
  assert.equal(generationContext.discoverInsights.evaluatedAlternative.source, 'none');
  assert.equal(generationContext.controllableDecisions[0].variable, 'Pumps enabled');
  assert.equal(generationContext.businessContext, undefined);
  assert.match(generationContext.interpretation, /Scenarios are conditions/);
  insight.selection.alternative = 'evaluation_unavailable';
  assert.equal(build(insight).generationContext.discoverInsights.evaluatedAlternative.source, 'evaluation_unavailable');
});

test('consistently improved tested cases stay scoped and stale or unavailable snapshots are rejected', () => {
  const insight = snapshot('all-better');
  assert.equal(build(insight).generationContext.discoverInsights.evaluatedAlternative.result, 'improves in every evaluated scenario');
  assert.throws(() => buildAdvisorContext(insight, { currentFacts: { ...insight.facts } }), /Current confirmed/);
  assert.throws(() => buildAdvisorContext(null), /Current confirmed/);
});

test('unlabeled worksheet addresses and workbook formatting defaults do not leave the validation boundary', () => {
  const insight = snapshot('pumping-station');
  insight.facts.objective = 'Maintenance!C5';
  insight.facts.format = 'General';
  insight.facts.decision = [{ variable: 'Maintenance!B2', original: 12, format: '' }];
  const { generationContext, validationFacts } = build(insight);
  assert.equal(generationContext.objective.measure, 'Primary economic objective');
  assert.equal(generationContext.objective.unit, 'unknown');
  assert.equal(generationContext.controllableDecisions[0].variable, 'Decision 1');
  assert.equal(validationFacts.decision[0].variable, 'Maintenance!B2');
});

test('magnitude mode adds scoped amounts without changing relationships or validation facts', () => {
  const insight = snapshot('supplier');
  const baseline = build(insight).generationContext.discoverInsights;
  const enriched = buildAdvisorContext(insight, { currentFacts: insight.facts, magnitudes: true });
  const { originalExposure, evaluatedAlternative } = enriched.generationContext.discoverInsights;
  const { largerToSmallerRatio, ...exposure } = originalExposure;
  const { effectMagnitudes, ...comparison } = evaluatedAlternative;
  assert.ok(largerToSmallerRatio > 3.5);
  assert.deepEqual(effectMagnitudes, { largestImprovement: 44, largestDeterioration: 15 });
  assert.deepEqual(exposure, baseline.originalExposure);
  assert.deepEqual(comparison, baseline.evaluatedAlternative);
  assert.equal(enriched.validationFacts, insight.facts);
});
