import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openEvaluationBudget } from '../../forecasting-coach/eval/local-provider.mjs';
import { judgeMessages, parseJudge } from './v073-judge.mjs';

if (process.env.SCENARIO_OPTIMIZATION_LIVE !== '1') throw Error('Explicit live authorization is required.');
const folder = new URL('../advisor-optimization.local/v073/', import.meta.url);
const original = JSON.parse(await readFile(new URL('development-enriched-compact.json', folder), 'utf8'));
const pending = original.rows.flatMap((row) => row.judgments.flatMap((judgment, index) =>
  judgment.scores ? [] : [{ row, index }]));
if (pending.length > 1) throw Error('This repair is limited to a single unscored comparison.');
if (!pending.length) process.exit(0);
const [{ row, index }] = pending;
const [a, b] = row.responses.slice(index, index + 2).map(({ draft }) => draft);
const input = judgeMessages({ decision: [row.detailed.calculated.objective, row.detailed.calculated.originalDecision],
  context: row.businessContext, insights: row.insights.text, a, b }, true);
if (!input) throw Error('Qualification sample exceeds the evaluation envelope.');
const url = new URL('../../forecasting-coach/dist/coach-ai-eval-v073-judge-repair-' + randomUUID() + '/', import.meta.url);
const budget = await openEvaluationBudget(fileURLToPath(url), {
  key: process.env.OPENAI_API_KEY, maxCalls: 1, maxMicros: 1_000_000,
});
try {
  const start = performance.now();
  const draft = await budget.complete(input, 640);
  const parsed = parseJudge(draft);
  const repair = { id: row.id, index, draft, milliseconds: Math.round(performance.now() - start),
    receipt: budget.snapshot(), result: parsed && { ...parsed, winner: { A: 'left', B: 'right', tie: 'tie' }[parsed.winner] } };
  await writeFile(new URL('judge-repair.json', folder), JSON.stringify(repair, null, 2), { flag: 'wx' });
  console.log(JSON.stringify(repair));
} finally {
  await budget.close();
}
