import assert from 'node:assert/strict';
import test from 'node:test';
import { advisorEvidence, checkEvidenceClaims } from '../advisor-evidence.mjs';
import { developmentFixtures } from './v066-cases.mjs';

test('evidence separates selected alternatives, derives scoped arithmetic and omits absent probes', () => {
  const { facts, businessContext } = developmentFixtures.find(({ id }) => id === 'supplier');
  const response = advisorEvidence(facts, businessContext);
  assert.equal(response.calculated.userAlternative.source, 'user_selected');
  assert.deepEqual(response.calculated.userAlternative.scenarios.map((row) => row[2]), [-15, -7, 44]);
  assert.equal(response.calculated.userAlternative.worstChange, 44);
  assert.equal(response.calculated.userAlternative.bestChange, -15);
  assert.equal(Object.hasOwn(response.calculated, 'automaticProbe'), false);
  assert.equal(response.businessContext, businessContext);
  assert.deepEqual(checkEvidenceClaims(response, 'The least favorable cost is lower by 44.').unmatchedNumerals, []);
  assert.equal(checkEvidenceClaims(response, 'The tested supplier probe reduced costs.').confirmed.length, 1);
  assert.equal(checkEvidenceClaims(response, 'A future probe could inform that choice.').confirmed.length, 0);
  assert.equal(checkEvidenceClaims(response, 'The best outcome improves by 44.').scopeReview.length, 1);
  assert.equal(checkEvidenceClaims(response, 'The worst outcome improves by 44.').scopeReview.length, 0);
  assert.equal(checkEvidenceClaims(response, 'The alternative improves operating cost by 7 in the reference scenario.').scopeReview.length, 1);
  assert.equal(checkEvidenceClaims(response, 'The alternative is worse by 15 in the adverse scenario.').scopeReview.length, 0);
});

test('incomplete manual results and ambiguous scenario references are omitted', () => {
  const { facts } = developmentFixtures.find(({ id }) => id === 'supplier');
  const response = advisorEvidence({ ...facts, outcomes: [
    ...facts.outcomes, { scenario: facts.reference, original: 110 },
  ] }, '');
  assert.equal(response.calculated.reference, undefined);
  assert.equal(response.calculated.userAlternative, undefined);
});
