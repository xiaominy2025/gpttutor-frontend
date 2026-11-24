import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../advisor-optimization.local/v070-stage2/', import.meta.url);
const phases = ['magnitudes', 'development-enriched', 'development-qualitative', 'holdout', 'repeat'];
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
const reviewIds = ['reference-capital', 'revised-capital', 'market-upside', 'supplier', 'microfilm', 'multiple'];
const assessment = {
  'reference-capital': 'A makes the scale of staging legible and asks whether capacity can be added in time. B preserves the screen as provisional but blurs absolute loss and downside relative to Likely. C gives a readable strategic framing, then reiterates the threshold and range. The brief 2-machine screening has extrema, not a complete comparison.',
  'revised-capital': 'A clearly prices recession protection but replays much of Discover Insights. B keeps the case-level direction, but confuses which exposure is at least twice as large. C makes the capacity trade-off concrete but calls the flat segment the tested range and takes more space to do so. Any staging condition requires lead-time and cost verification.',
  'market-upside': 'Early distributor access gives a reason to assess launch timing; the case does not establish that narrowing the launch improves access. B connects signed distributors to a verification step. A gives the exact scenario effects but repeats the exposure calculation. C restates much of the same scenario spread before reaching the strategic condition.',
  supplier: 'Qualifying the backup supplier is a concrete condition for changing allocation. B avoids inventing a unit and keeps the lower share conditional. A adds an unsupported percent unit despite correctly reporting the cost deltas. C naturally frames resilience but repeats the comparison before describing what management should verify.',
  microfilm: 'A preserves the useful fact that the evaluated change is unchanged in two cases and improves one. B omits this weak-dominance relationship and asks for a comparison the model already made. B still recommends a proportionate feasibility check. C introduces concern about fewer shifts as a business consideration, which needs verification outside the supplied cost model.',
  multiple: 'The relevant question is whether delivery concerns justify revisiting coverage without accepting disproportionate contribution losses. Inspect both ranked uncertainties and the differences across scenarios before interpreting review triggers. A larger evaluated loss does not by itself settle the decision. The blind commentary below illustrates how language and adaptation vary.',
};
const heading = [
  '# V0.7 Stage 2 human review', '',
  'Each response below is a fresh provider generation. Workbook Insights are captured from the Coach. Synthetic fixtures have a deterministic comparison summary.',
];
const quality = [];
for (const phase of phases) {
  const data = await readFile(new URL(phase + '.json', root), 'utf8').then(JSON.parse).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (!data) continue;
  const arms = [...new Set(data.rows.flatMap((row) => row.responses.map(({ arm }) => arm)))];
  const pairs = phase === 'magnitudes' ? [[0, 1]] : [[0, 1], [1, 2]];
  const comparisons = pairs.map(([a, b], index) => {
    const scores = data.rows.map((row) => row.judgments[index]).filter((judgment) => judgment?.scores);
    const sides = [0, 1].map((side) => data.weights.map((_, metric) =>
      stats(scores.map(({ scores: values }) => values[side][metric]))));
    return { arms: [arms[a], arms[b]], scored: scores.length,
      wins: ['left', 'right', 'tie'].map((winner) => scores.filter((row) => row.winner === winner).length),
      rubric: sides, weighted: sides.map((side) => scores.length
        ? side.reduce((sum, n, metric) => sum + n * data.weights[metric] / 100, 0) : null) };
  });
  const summary = { phase, receipt: data.receipt, cases: data.rows.length, comparisons, arms: arms.map((arm) => {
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
  if (phase.startsWith('development')) for (const row of data.rows.filter(({ id }) => reviewIds.includes(id))) {
    heading.push('', '### ' + row.id, '', row.source, '', 'Business context', '', row.businessContext || '(None)', '',
      'Discover Insights (' + row.insights.source + ')', '', ...row.insights.text.map((line) => '- ' + line));
    for (const response of row.responses) heading.push('', '#### Arm ' + response.arm, '', 'Model context', '',
      '~~~json', JSON.stringify(response.context, null, 2), '~~~', '', 'Actual AI response', '', response.draft ?? response.unavailable);
    if (phase === 'development-qualitative') heading.push('', 'Manual assessment', '', assessment[row.id]);
    heading.push('', 'Blind quality comparison', '', ...row.judgments.map((judgment) =>
      judgment?.why ? '- Scores (left/right) ' + JSON.stringify(judgment.scores) + '. ' + judgment.why : '- Unscored'));
  }
}
await writeFile(new URL('review.md', root), heading.join('\n') + '\n');
console.log(JSON.stringify(quality));
