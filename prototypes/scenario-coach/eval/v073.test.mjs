import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMinimalContext } from '../advisor-v073.mjs';
import { judgeMessages, parseJudge } from './v073-judge.mjs';
import { cases } from './v070-stage2-holdout.mjs';

const facts = cases.find(({ id }) => id === 'printing-shifts').facts;
const selection = { alternative: 'user_selected', sensitivity: 'ranked', nextUncertainty: null };

test('minimal context preserves cost dominance and full separate validation facts', () => {
  const built = buildMinimalContext({ facts, selection }, { currentFacts: facts, businessContext: 'Orders can change weekly.' });
  assert.strictEqual(built.validationFacts, facts);
  const context = built.generationContext;
  assert.equal(context.objective.direction, 'minimize');
  assert.equal(context.userSuppliedBusinessContext, 'Orders can change weekly.');
  assert.equal(context.conclusions.at(-1).sameScenarioComparison, 'alternative no worse across evaluated cases and better in at least one');
  assert.doesNotMatch(JSON.stringify(context), /outcomeSpread|alternativeMinusOriginal|originalScenarios/);
  assert.throws(() => buildMinimalContext({ facts, selection }, { currentFacts: { ...facts } }), /Current confirmed/);
});

test('judge preserves both narratives within a compact evidence envelope', () => {
  const a = 'Alternative management advice. '.repeat(38);
  const b = 'Baseline management advice. '.repeat(38);
  const request = judgeMessages({ decision: ['capacity'], context: 'Operate safely.', insights: ['Context. '.repeat(700)], a, b });
  const input = JSON.parse(request[1].content);
  assert.equal(input.a, a);
  assert.equal(input.b, b);
  assert.ok(input.insights.length <= 850);
});

test('judge validates all rubric criteria and rejects truncated output', () => {
  assert.deepEqual(parseJudge('A|4,4,4,4,4,4|3,3,3,3,3,3|A adds a feasible check.'), {
    winner: 'A', scores: [[4,4,4,4,4,4],[3,3,3,3,3,3]], why: 'A adds a feasible check.',
  });
  assert.equal(parseJudge('A|4,4,4,4,4,4|3,3,3'), null);
  assert.equal(parseJudge('A|4,4,4,4,4,4|3,3,3,3,3,6|Invalid'), null);
});
