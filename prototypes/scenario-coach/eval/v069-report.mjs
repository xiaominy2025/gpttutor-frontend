import { readFileSync } from 'node:fs';

const phases = process.argv.slice(2);
const totals = { calls: 0, inputTokens: 0, outputTokens: 0, spentMicros: 0, reservedMicros: 0, carriedMicros: 0 };
for (const phase of phases.length ? phases : ['controls', 'A', 'B', 'C', 'holdout', 'repeat']) {
  const { rows, summary, receipt } = JSON.parse(readFileSync(new URL('../advisor-optimization.local/v069/' + phase + '.json', import.meta.url)));
  for (const key of Object.keys(totals)) totals[key] += receipt[key];
  const profiles = rows[0].responses.map((_, index) => {
    const results = rows.map(({ responses }) => responses[index]);
    const total = (selector) => results.reduce((sum, item) => sum + selector(item), 0);
    return {
      generated: results.filter(({ draft }) => draft).length,
      unavailable: results.filter(({ unavailable }) => unavailable).map(({ unavailable }) => unavailable),
      meanMs: Math.round(total((item) => (item.usage?.milliseconds ?? 0) + (item.considerations?.usage?.milliseconds ?? 0)) / results.length),
      input: total((item) => (item.usage?.input ?? 0) + (item.considerations?.usage?.input ?? 0)),
      output: total((item) => (item.usage?.output ?? 0) + (item.considerations?.usage?.output ?? 0)),
      reasoningTokens: total((item) => item.reasoningTokens ?? 0),
      microUSD: total((item) => (item.usage?.microUSD ?? 0) + (item.considerations?.usage?.microUSD ?? 0)),
    };
  });
  console.log(JSON.stringify({ phase, summary, profiles, receipt }));
}
console.log(JSON.stringify(totals));
