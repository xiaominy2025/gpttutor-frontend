import { readFileSync } from 'node:fs';
const folder = new URL('../advisor-optimization.local/v0691/', import.meta.url);
const options = process.argv.slice(2);
const weights = { reasoning: [30,25,25,20], editing: [35,30,25,10], end: [25,25,15,15,10,10] };
for (const phase of options.length ? options : ['reasoning-pilot','reasoning','editing','end','holdout','repeat']) {
  const { rows, receipt } = JSON.parse(readFileSync(new URL(phase + '.json', folder)));
  const rubric = weights[phase] ?? weights.end;
  const groups = rows.find(({ reviews }) => reviews?.length)?.reviews.length ?? 0;
  const pairs = Array.from({ length: groups }, (_, index) => {
    const scored = rows.map(({ reviews }) => reviews?.[index]).filter((review) => review?.scores);
    const means = [0,1].map((side) => rubric.map((_, i) => scored.length
      ? scored.reduce((sum, row) => sum + row.scores[side][i], 0) / scored.length : null));
    return { scored: scored.length, means, weighted: means.map((dims) => dims.reduce((sum, value, i) => sum + value * rubric[i] / 100, 0)),
      wins: ['left','right','tie'].map((side) => scored.filter(({ winner }) => winner === side).length) };
  });
  const count = Math.max(...rows.map(({ outputs }) => outputs?.length ?? 0));
  const profiles = Array.from({ length: count }, (_, index) => {
    const entries = rows.map((row) => ({ response:row.outputs?.[index], reason:index===3 ? row.reason : null,
      retry:index===3 ? row.reasonRetry : null, words:row.audit?.[index]?.words ?? 0 }));
    const available = entries.filter(({ response }) => response?.draft);
    const sum = (key) => entries.reduce((n, { response, reason, retry }) =>
      n + (response?.[key] ?? 0) + (reason?.[key] ?? 0) + (retry?.[key] ?? 0), 0);
    return { available: available.length, validated: available.filter(({ response }) => response.validated).length,
      words: available.length ? entries.reduce((n,row) => n + row.words,0) / available.length : null,
      meanMs: Math.round(sum('ms') / entries.length), input:sum('input'), output:sum('output'), cost:sum('cost') };
  });
  console.log(JSON.stringify({phase, receipt, pairs, profiles}));
}
