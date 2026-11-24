import { readFileSync } from 'node:fs';
const phases = (process.argv.length > 2 ? process.argv.slice(2) : ['A', 'B', 'C', 'holdout', 'repeat']);
const total = { calls: 0, inputTokens: 0, outputTokens: 0, spentMicros: 0, reservedMicros: 0, carriedMicros: 0 };
const latencies = [];
let unavailable = 0;
for (const phase of phases) {
  const { summary, rows, receipt } = JSON.parse(readFileSync(new URL('../advisor-optimization.local/v068/' + phase + '.json', import.meta.url)));
  for (const key of Object.keys(total)) total[key] += receipt[key];
  const requests = rows.flatMap(({ responses, evaluation }) => [...responses, ...(evaluation ? [evaluation] : [])]);
  unavailable += requests.filter((r) => r.unavailable).length;
  latencies.push(...requests.map(({ usage }) => usage.milliseconds));
  console.log(JSON.stringify({ phase, summary, receipt, unavailable: requests.filter((r) => r.unavailable) }));
}
latencies.sort((a, b) => a - b);
console.log(JSON.stringify({ total, unavailable, meanMs: Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length),
  medianMs: latencies[Math.floor(latencies.length / 2)], rangeMs: [latencies[0], latencies.at(-1)] }));
