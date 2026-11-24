import { readFileSync } from 'node:fs';
const folder = new URL('../advisor-optimization.local/v0692/', import.meta.url);
const options = process.argv.slice(2);
const rubric = [25,25,15,15,10,10];
for (const phase of options.length ? options : ['development','holdout','repeat']) {
  const { rows, receipt } = JSON.parse(readFileSync(new URL(phase + '.json', folder)));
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
    const entries = rows.map((row) => ({ response:row.outputs?.[index], words:row.audit?.[index]?.words ?? 0 }));
    const available = entries.filter(({ response }) => response?.draft);
    const sum = (key) => entries.reduce((n, { response }) => n + (response?.[key] ?? 0), 0);
    return { available: available.length,
      words: available.length ? entries.reduce((n,row) => n + row.words,0) / available.length : null,
      meanMs: Math.round(sum('ms') / entries.length), input:sum('input'), output:sum('output'), cost:sum('cost') };
  });
  console.log(JSON.stringify({phase, receipt, pairs, profiles}));
}
