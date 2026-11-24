import assert from 'node:assert/strict';
import test from 'node:test';
import { validAdvisorRequest } from '../advisor-server.mjs';
import { cases } from './cases.mjs';
import { generationMessages } from './prompts.mjs';
import { judgePair, parsePair, screen, summarize, weights } from './rubric.mjs';

test('all synthetic cases pass the production schema and preserve identical evidence across prompts', () => {
  assert.equal(new Set(cases.map(({ id }) => id)).size, 12);
  for (const split of ['development', 'holdout']) assert.equal(cases.filter((item) => item.split === split).length, 6);
  for (const { facts, businessContext } of cases) {
    const item = { facts, businessContext };
    assert.ok(validAdvisorRequest(item));
    assert.deepEqual(generationMessages(item, 'strategy-v1')[1], generationMessages(item)[1]);
  }
});

test('blind order is stable and material failures override a high weighted score', () => {
  const item = cases[0];
  const pair = judgePair(item, 'draft alpha', 'draft beta', 'pinned');
  assert.deepEqual(pair, judgePair(item, 'draft alpha', 'draft beta', 'pinned'));
  const review = (grade, failures) => ({ scores: Object.fromEntries(Object.keys(weights).map((key) => [key, grade])),
    failures, note: 'Concrete case note.' });
  const baseline = review(3, []);
  const candidate = review(5, ['scenarios']);
  const reviews = parsePair(JSON.stringify({ reviews: pair.flip ? [candidate, baseline] : [baseline, candidate] }), pair.flip);
  const checked = screen(generationMessages(item), 'Review observable demand before committing.');
  const result = summarize([{ id: item.id, reviews, checks: [checked, checked] }]);
  assert.equal(result.candidate, 5);
  assert.equal(result.qualifies, false);
  assert.deepEqual(result.blocked, [item.id]);
  assert.ok(screen(generationMessages(item), 'A 79% chance justifies commitment.').requiresReview);
  assert.throws(() => parsePair(JSON.stringify({ reviews: [baseline, review(6, [])] }), false));
  const unexpected = parsePair(JSON.stringify({ reviews: [baseline, review(5, ['grounding'])] }), false);
  assert.equal(summarize([{ id: item.id, reviews: unexpected, checks: [checked, checked] }]).qualifies, false);
});
