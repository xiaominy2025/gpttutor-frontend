import { readFile } from 'node:fs/promises';
import { developmentFixtures } from './v066-cases.mjs';

const directory = new URL('../advisor-optimization.local/v066/', import.meta.url);
const read = async (file) => JSON.parse(await readFile(new URL(file, directory), 'utf8'));
const development = await read('development.json');
const holdout = await read('holdout.json');
const { reservedCases } = await import('./v066-holdout.mjs');
const contexts = new Map([...developmentFixtures, ...reservedCases].map(({ id, businessContext }) => [id, businessContext]));

const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const phrases = (text) => {
  const tokens = words(text);
  return new Set(tokens.slice(0, -4).map((_token, index) => tokens.slice(index, index + 5).join(' ')));
};
const overlap = ({ id, response }) => {
  const source = phrases(contexts.get(id) ?? '');
  const answer = phrases(response.draft ?? '');
  return [...source].filter((phrase) => answer.has(phrase)).length;
};
const output = [development, holdout].map(({ phase, summary, rows, configured, actualModels }) => ({
  phase, configured, actualModels,
  variants: summary.map((variant) => {
    const samples = rows.filter((row) => row.variant === variant.variant);
    return { ...variant, contextRepeatCases: samples.filter((row) => overlap(row) > 0).map(({ id }) => id) };
  }),
}));
console.log(JSON.stringify({ stages: output, receipt: holdout.cumulativeReceipt }, null, 2));
