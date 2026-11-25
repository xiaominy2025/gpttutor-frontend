import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { openEvaluationBudget } from '../../forecasting-coach/eval/local-provider.mjs';
import { boundAdvisorInputTokens } from '../../forecasting-coach/alpha-advisor-provider.mjs';
import { advisorMessages, outputLimit } from '../advisor-baseline.mjs';
import { advisorEvidence, checkEvidenceClaims } from '../advisor-evidence.mjs';
import { advisorContradictions } from '../advisor-factual-checks.mjs';
import { validNarrative } from '../advisor-contract.mjs';
import { candidateMessages } from '../advisor-action-first.experimental.mjs';
import { timingCases } from './v072-development.mjs';
import { cases as regression } from './v068-holdout.mjs';

const [captures, directory] = process.argv.slice(2);
if (process.env.SCENARIO_OPTIMIZATION_LIVE !== '1' || !captures || !directory) throw Error('Explicit local live evaluation required.');
const fixtures = JSON.parse(await readFile(captures, 'utf8'));
const cases = ['reference-capital', 'revised-capital', 'supplier', 'nonlinear'].map(id => {
  const row = fixtures.find(item => item.id === id);
  return { ...row, businessContext: row.context.businessContext ?? '' };
}).concat(timingCases.slice(0, 2), regression.filter(row => row.id === 'warranty'));
if (cases.length !== 7) throw Error('Incomplete evaluation cases.');
await mkdir(directory, { recursive: true });
let returnedModel;
const budget = await openEvaluationBudget(directory, {
  key: process.env.OPENAI_API_KEY, maxCalls: 1 + cases.length * 2, maxMicros: 832 * (1 + cases.length * 2),
  async transport(url, options) {
    const response = await fetch(url, options);
    returnedModel = (await response.clone().json().catch(() => null))?.model;
    return response;
  },
});
try {
  if (process.env.SCENARIO_RECONCILE_REJECTED_KEY === '1') {
    const state = budget.snapshot();
    if (state.calls !== 1 || state.spentMicros !== 0 || !state.reservedMicros) throw Error('Unexpected reconciliation state.');
    await writeFile(join(directory, 'reconciliation.json'), JSON.stringify({
      disposition: 'Carry full reservation for confirmed HTTP 401 invalid_api_key; no confirmed provider usage.',
      reservedMicros: state.reservedMicros,
    }), { flag: 'wx' });
    await budget.carryReservation();
  }
  for (const [index, row] of cases.entries()) {
    const { id, facts, businessContext = '', source = 'permanent synthetic regression' } = row;
    const evidence = advisorEvidence(facts, businessContext);
    const [system] = advisorMessages(facts, businessContext);
    const arms = {
      A: [system, { role: 'user', content: JSON.stringify(evidence) }],
      B: candidateMessages(facts, businessContext),
    };
    const result = { id, source, facts, businessContext, arms: {} };
    for (const arm of index % 2 ? ['B', 'A'] : ['A', 'B']) {
      const input = arms[arm];
      const bound = boundAdvisorInputTokens({ input });
      const bytes = Buffer.byteLength(JSON.stringify({
        model: 'gpt-6-luna', input, max_output_tokens: outputLimit, store: false, service_tier: 'default', reasoning: { effort: 'none' },
      }));
      if (bound > 4096 || bytes > 24_576) throw Error('Alpha envelope exceeded: ' + id + ' ' + arm);
      const before = budget.snapshot(), start = performance.now();
      returnedModel = undefined;
      const draft = await budget.complete(input, outputLimit);
      const after = budget.snapshot();
      if (returnedModel !== 'gpt-6-luna') throw Error('Unexpected provider model.');
      result.arms[arm] = { draft, words: draft.trim().split(/\s+/).length, bound, bytes,
        ms: Math.round(performance.now() - start), input: after.inputTokens - before.inputTokens,
        output: after.outputTokens - before.outputTokens, cost: after.spentMicros - before.spentMicros,
        valid: validNarrative(draft), contradictions: advisorContradictions(facts, draft, businessContext),
        reviewFlags: checkEvidenceClaims(evidence, draft),
      };
      await writeFile(join(directory, id + '.json'), JSON.stringify(result, null, 2));
      console.log(id, arm, result.arms[arm].words, result.arms[arm].ms, result.arms[arm].contradictions.length);
    }
  }
} finally {
  console.log(JSON.stringify(budget.snapshot()));
  await budget.close();
}
