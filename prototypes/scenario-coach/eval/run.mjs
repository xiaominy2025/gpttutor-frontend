import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { openEvaluationBudget } from '../../forecasting-coach/eval/local-provider.mjs';
import { boundAdvisorInputTokens } from '../../forecasting-coach/alpha-advisor-provider.mjs';
import { promptVersion } from '../advisor-prompt.mjs';
import { validAdvisorRequest } from '../advisor-server.mjs';
import { cases } from './cases.mjs';
import { generation, generationMessages, variants } from './prompts.mjs';
import { judgePair, parsePair, screen, summarize, weights } from './rubric.mjs';

const [mode = 'plan', phase = 'development', ...chosen] = process.argv.slice(2);
const candidates = chosen.length ? chosen : Object.keys(variants).slice(0, 2);
const authors = [promptVersion, ...candidates];
const ledger = process.env.COACH_EVAL_LEDGER_DIR ??
  fileURLToPath(new URL('../../forecasting-coach/dist/coach-ai-eval/', import.meta.url));
const evaluationVersion = 'scenario-pilot-v1';
const directory = fileURLToPath(new URL('../advisor-optimization.local/' + evaluationVersion + '/' + mode + '/', import.meta.url));
const maxPerRequest = 832; // Shared provider's conservative 4,096 input / 640 output envelope.
const exerciseCeiling = 2_000_000;
const ordinaryReserve = 500_000;
const fingerprint = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const seed = fingerprint([evaluationVersion, cases, generation, generationMessages(cases[0]), weights, variants, candidates]);
const development = cases.filter(({ split }) => split === 'development');
const holdout = cases.filter(({ split }) => split === 'holdout');
const devCalls = development.length * (authors.length + candidates.length * 2);
const holdoutCalls = holdout.length * 4;
const plan = { baseline: promptVersion, generation, candidates, development: development.map(({ id }) => id),
  holdout: holdout.map(({ id }) => id), devCalls, holdoutCalls, estimatedMaximumMicros: (devCalls + holdoutCalls) * maxPerRequest,
  exerciseCeilingMicros: exerciseCeiling, ordinaryReserveMicros: ordinaryReserve, fingerprint: seed };
const getJSON = async (path) => JSON.parse(await readFile(path, 'utf8').catch((error) => {
  if (error.code !== 'ENOENT') throw error;
  return 'null';
}));
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2), { flag: 'wx' });

export async function readSharedRemaining() {
  const month = new Date().toISOString().slice(0, 7);
  const { stdout } = await promisify(execFile)('aws', [
    'dynamodb', 'get-item', '--profile', 'decisiontree-production', '--table-name', 'decisiontree-prod-data',
    '--key', JSON.stringify({ pk: { S: 'NAVIGATOR#BUDGET#' + month }, sk: { S: 'STATE' } }),
    '--consistent-read', '--projection-expression', 'spent,reserved,paused,version', '--output', 'json',
    '--no-cli-pager', '--cli-connect-timeout', '5', '--cli-read-timeout', '5',
  ], { timeout: 12000, windowsHide: true }).catch(() => { throw Error('Shared monthly usage is unavailable. No live evaluation was admitted.'); });
  const { Item } = JSON.parse(stdout);
  const values = [Item?.spent?.N, Item?.reserved?.N, Item?.version?.N];
  if (values.some((value) => !/^\d+$/.test(value ?? '') || !Number.isSafeInteger(Number(value))) ||
      Number(values[2]) < 1 || Item.paused?.BOOL === true) throw Error('Shared monthly ledger is missing, paused or invalid.');
  return 10_000_000 - Number(values[0]) - Number(values[1]);
}

async function main() {
  if (new Set(candidates).size !== candidates.length || !candidates.every((id) => Object.hasOwn(variants, id)) ||
      cases.some(({ facts, businessContext }) => !validAdvisorRequest({ facts, businessContext }))) throw Error('Invalid evaluation configuration.');
  if (mode === 'plan') { console.log(JSON.stringify(plan, null, 2)); return; }
  if (!['mock', 'live'].includes(mode) || !['development', 'holdout'].includes(phase)) throw Error('Use plan, mock or live with development or holdout.');
  if (mode === 'live' && process.env.SCENARIO_OPTIMIZATION_LIVE !== '1') throw Error('Live optimization is disabled.');
  const plannedCalls = phase === 'development' ? devCalls : holdoutCalls;
  const plannedMicros = plannedCalls * maxPerRequest;
  const available = mode === 'live' ? await readSharedRemaining() : 0;
  if (mode === 'live' && available < plannedMicros + ordinaryReserve) throw Error('Shared balance cannot admit this phase with ordinary testing headroom.');
  await mkdir(directory, { recursive: true });
  const manifestPath = join(directory, 'manifest.json');
  const manifest = await getJSON(manifestPath);
  if (manifest && manifest.fingerprint !== seed) throw Error('Evaluation inputs changed. Use a newly authorized evaluation directory.');
  if (!manifest) await save(manifestPath, { ...plan, mode });
  const freezePath = join(directory, 'frozen.json');
  const frozen = await getJSON(freezePath);
  if (phase === 'holdout' && !frozen?.candidate) throw Error('No development candidate passed the gates.');
  const reportPath = join(directory, phase + '.json');
  if (await getJSON(reportPath)) throw Error('Phase already completed.');
  const reviewed = phase === 'development' ? candidates : [frozen.candidate];
  const budget = mode === 'live' ? await openEvaluationBudget(ledger, {
    key: process.env.OPENAI_API_KEY, maxCalls: Number(process.env.COACH_EVAL_MAX_CALLS ?? 64),
    maxMicros: Number(process.env.COACH_EVAL_MAX_MICROS ?? 50_000),
  }) : null;
  const initial = budget?.snapshot();
  try {
    let calls = 0;
    const complete = async (messages, kind, mockScore) => {
      const key = fingerprint([kind, messages]);
      const path = join(directory, key + '.json');
      const prior = await getJSON(path);
      if (prior) return prior;
      if (++calls > plannedCalls || calls * maxPerRequest > Math.min(exerciseCeiling / 2, plannedMicros)) {
        throw Error('Evaluation dispatch ceiling reached.');
      }
      const before = budget?.snapshot();
      const started = performance.now();
      let draft;
      if (budget) {
        const remaining = await readSharedRemaining();
        if (remaining < ordinaryReserve + before.spentMicros + before.carriedMicros + maxPerRequest ||
            before.spentMicros - initial.spentMicros + maxPerRequest > plannedMicros ||
            boundAdvisorInputTokens({ input: messages }) > 4096) throw Error('Shared headroom or input envelope exhausted.');
        draft = await budget.complete(messages, generation.outputLimit);
      } else if (kind === 'judge') {
        const scores = (n) => Object.fromEntries(Object.keys(weights).map((key) => [key, n]));
        draft = JSON.stringify({ reviews: mockScore.map((n) => ({ scores: scores(n), failures: [], note: 'Mock wiring fixture.' })) });
      } else draft = messages[0].content.includes('Editorial emphasis:')
        ? 'Mock candidate: review the practical commitment before proceeding.'
        : 'Mock baseline: review the decision after seeing the evidence.';
      const after = budget?.snapshot();
      const record = { draft, usage: budget ? { milliseconds: Math.round(performance.now() - started),
        microUSD: after.spentMicros - before.spentMicros,
        inputTokens: after.inputTokens - before.inputTokens, outputTokens: after.outputTokens - before.outputTokens } : null };
      await save(path, record);
      return record;
    };
    const pairs = Object.fromEntries(reviewed.map((id) => [id, []]));
    async function review(judge) {
      const grades = judge.flip ? [4, 3] : [3, 4];
      if (boundAdvisorInputTokens({ input: judge.messages }) <= 4096) {
        const result = await complete(judge.messages, 'judge', grades);
        return { reviews: parsePair(result.draft, judge.flip), judgeUsage: [result.usage] };
      }
      const [system, data] = judge.messages;
      const { drafts, ...evidence } = JSON.parse(data.content);
      const reviews = [], judgeUsage = [];
      for (const [index, draft] of drafts.entries()) {
        const result = await complete([
          { ...system, content: system.content.replace('both drafts', 'the one draft') },
          { ...data, content: JSON.stringify({ ...evidence, drafts: [draft] }) },
        ], 'judge', [grades[index]]);
        reviews.push(parsePair(result.draft, false, 1)[0]);
        judgeUsage.push(result.usage);
      }
      return { reviews: judge.flip ? reviews.reverse() : reviews, judgeUsage };
    }
    for (const item of phase === 'development' ? development : holdout) {
      const baselineMessages = generationMessages(item);
      const baseline = await complete(baselineMessages, 'generate');
      for (const id of reviewed) {
        const messages = generationMessages(item, id);
        const candidate = await complete(messages, 'generate');
        const checks = [screen(baselineMessages, baseline.draft), screen(messages, candidate.draft)];
        const judge = judgePair(item, baseline.draft, candidate.draft, seed + id);
        pairs[id].push({ id: item.id, baseline, candidate, checks, ...await review(judge) });
      }
    }
    const results = Object.entries(pairs).map(([variant, rows]) => ({ variant, ...summarize(rows), rows }))
      .sort((a, b) => b.candidate - a.candidate);
    const winner = results.find(({ qualifies }) => qualifies);
    if (phase === 'development' && winner) await save(freezePath, { candidate: winner.variant, fingerprint: seed });
    const report = { mode, phase, liveEvidence: mode === 'live', calls, results, selected: winner?.variant ?? null, receipt: budget?.snapshot() };
    await save(reportPath, report);
    console.log(JSON.stringify({ mode, phase, calls, selected: winner?.variant ?? null, reportPath }));
  } finally {
    await budget?.close();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
