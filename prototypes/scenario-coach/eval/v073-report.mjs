import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../advisor-optimization.local/v073/', import.meta.url);
const phases = ['development-enriched-compact', 'holdout'];
const stats = (values) => values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null;
const bytes = (context) => Buffer.byteLength(JSON.stringify(context));
function phrases(text) {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return words.slice(4).map((_, index) => words.slice(index, index + 5).join(' '));
}
function insightOverlap(draft, insights) {
  const output = phrases(draft);
  const source = new Set(insights.flatMap(phrases));
  return output.length ? output.filter((phrase) => source.has(phrase)).length / output.length : 0;
}
const reviewIds = ['reference-capital', 'revised-capital', 'market-upside', 'supplier', 'microfilm', 'multiple', 'fixed-commitment', 'adjustable-commitment', 'installed-commitment', 'growth-deadline'];
const heading = [
  '# V0.73 minimal management context human review', '',
  'Each response below is a fresh provider generation. Workbook Insights are captured from the Coach. Synthetic fixtures have a deterministic comparison summary.',
];
const quality = [];
const repair = await readFile(new URL('judge-repair.json', root), 'utf8').then(JSON.parse).catch((error) => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});
for (const phase of phases) {
  const data = await readFile(new URL(phase + '.json', root), 'utf8').then(JSON.parse).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (!data) continue;
  if (phase.startsWith('development') && repair?.result) {
    const row = data.rows.find(({ id }) => id === repair.id);
    const old = row.judgments[repair.index];
    row.judgments[repair.index] = { ...repair.result, attempts: old.attempts, repaired: true };
  }
  const arms = [...new Set(data.rows.flatMap((row) => row.responses.map(({ arm }) => arm)))];
  const pairs = [[0, 1], [1, 2]];
  const comparisons = pairs.map(([a, b], index) => {
    const scores = data.rows.map((row) => row.judgments[index]).filter((judgment) => judgment?.scores);
    const sides = [0, 1].map((side) => data.weights.map((_, metric) =>
      stats(scores.map(({ scores: values }) => values[side][metric]))));
    return { arms: [arms[a], arms[b]], scored: scores.length,
      wins: ['left', 'right', 'tie'].map((winner) => scores.filter((row) => row.winner === winner).length),
      rubric: sides, weighted: sides.map((side) => scores.length
        ? side.reduce((sum, n, metric) => sum + n * data.weights[metric] / 100, 0) : null) };
  });
  const summary = { phase, receipt: data.receipt, cases: data.rows.length, comparisons, evaluation: { attempted: data.rows.flatMap(row => row.judgments).length, scored: data.rows.flatMap(row => row.judgments).filter(j => j?.scores).length, retries: data.rows.flatMap(row => row.judgments).filter(j => j?.attempts?.length > 1).length, misses: data.rows.flatMap(row => row.judgments).filter(j => j?.reason).map(j => j.reason) }, arms: arms.map((arm) => {
    const all = data.rows.flatMap((row) => row.responses.filter((response) => response.arm === arm));
    const complete = all.filter(({ draft }) => draft);
    return { arm, completed: complete.length, bytes: stats(all.map(({ context }) => bytes(context))),
      words: stats(complete.map(({ audit }) => audit.words)),
      workbookInsightOverlap: stats(data.rows.filter(({ insights }) => insights.source === 'captured Coach').flatMap(({ responses, insights }) =>
        responses.filter((response) => response.arm === arm && response.draft).map(({ draft }) => insightOverlap(draft, insights.text)))),
      milliseconds: stats(all.filter(({ ms }) => ms).map(({ ms }) => ms)),
      contradictions: complete.flatMap(({ audit }) => audit.contradictions),
      confirmedClaimFailures: complete.flatMap(({ audit }) => audit.claims.confirmed),
      unmatchedNumericalHints: data.rows.flatMap(({id,responses}) => responses.filter((response) =>
        response.arm === arm && response.audit?.claims.unmatchedNumerals.length).map(({audit}) => [id,audit.claims.unmatchedNumerals])),
      missing: all.filter(({ draft }) => !draft).map(({ unavailable }) => unavailable) };
  }) };
  quality.push(summary);
  heading.push('', '## ' + phase, '', 'Receipt and blind scoring averages', '', '~~~json', JSON.stringify(summary, null, 2), '~~~');
  if (phase !== 'holdout') for (const row of data.rows.filter(({ id }) => phase === 'repeat' || reviewIds.includes(id))) {
    heading.push('', '### ' + row.id, '', row.source, '', 'Business context', '', row.businessContext || '(None)', '',
      'Discover Insights (' + row.insights.source + ')', '', ...row.insights.text.map((line) => '- ' + line));
    for (const response of row.responses) heading.push('', '#### Arm ' + response.arm, '', 'Model context', '',
      '~~~json', JSON.stringify(response.context, null, 2), '~~~', '', 'Actual AI response', '', response.draft ?? response.unavailable,
      '', 'Automated factual assessment', '', response.audit
        ? '~~~json\n' + JSON.stringify(response.audit, null, 2) + '\n~~~' : 'No draft to assess.');
    heading.push('', 'Blind quality comparison', '', ...row.judgments.map((judgment) =>
      judgment?.why ? '- Scores (left/right) ' + JSON.stringify(judgment.scores) + '. ' + judgment.why : '- Unscored: ' + (judgment?.reason ?? 'unknown')));
  }
}
const report = await readFile(new URL('./V073.md', import.meta.url), 'utf8');
const manual = report.split('## Case review')[1]?.split('## Development and freeze')[0]?.trim();
if (manual) heading.push('', '## Manual case assessment', '', manual);
await writeFile(new URL('review.md', root), heading.join('\n') + '\n');
console.log(JSON.stringify(quality));
