import { createWorkbookEngine } from '../workbook-engine.js';
import { validateDistribution } from './distributions.js';
import { addSensitivity } from './sensitivity.js';
import { createPertSampler } from './pert.js';

export const samplingVersion = 'mulberry32-box-muller-v1';
const workBudget = 10_000_000;
const maximumAlternatives = 6;

export function createRandom(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xFFFFFFFF) throw Error('Use a seed from 0 to 4,294,967,295.');
  let state = seed;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function createSampler(distribution, random) {
  const { kind, parameters } = validateDistribution(distribution);
  if (kind === 'pert') return createPertSampler(parameters, random);
  if (kind === 'uniform') return () => parameters.minimum + (parameters.maximum - parameters.minimum) * random();
  if (kind === 'triangular') {
    const { minimum, mode, maximum } = parameters;
    const width = maximum - minimum;
    const split = (mode - minimum) / width;
    return () => {
      const u = random();
      return u < split
        ? minimum + width * Math.sqrt(u * split)
        : maximum - width * Math.sqrt((1 - u) * (1 - split));
    };
  }
  const { mean, standardDeviation } = parameters;
  return () => mean + standardDeviation * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

export function parseAlternatives(text) {
  const parts = text.split(/[,\n]/).map(part => part.trim());
  if (parts.length > maximumAlternatives) throw Error('Use at most 6 decision alternatives in this prototype.');
  if (parts.length < 2 || parts.some(part => !part || !Number.isFinite(Number(part)))) {
    throw Error('Enter at least two numerical decision values, separated by commas.');
  }
  const values = parts.map(Number);
  if (new Set(values).size !== values.length) throw Error('Use distinct decision values.');
  return values.sort((a, b) => a < b ? -1 : Number(a > b));
}

export function validateSimulationWorkload(formulas, uncertainties, alternatives, draws) {
  if (Math.max(formulas, uncertainties, 1) * alternatives * draws > workBudget || alternatives * draws > 1_000_000) {
    throw Error('This run exceeds the local prototype work budget. Reduce simulation runs or decision alternatives.');
  }
}

export function runSimulation({ sheets, uncertainties, decision, alternatives, output, draws, seed }, progress = () => {}) {
  if (!Number.isSafeInteger(draws) || draws < 2) throw Error('Enter a whole number of draws, at least 2.');
  if (draws > 20_000) throw Error('Use at most 20,000 draws per alternative. This run exceeds the local work budget.');
  if (!uncertainties.length) throw Error('Confirm at least one uncertainty distribution.');
  const random = createRandom(seed);
  const samplers = uncertainties.map(({ distribution }) => createSampler(distribution, random));
  const engine = createWorkbookEngine(sheets);
  const values = decision ? alternatives : [null];
  if (decision && (!Array.isArray(values) || values.length < 1 || values.length > maximumAlternatives ||
      values.some(value => !Number.isFinite(value)) || new Set(values).size !== values.length)) {
    throw Error('Use 1 to 6 distinct finite decision values.');
  }
  validateSimulationWorkload(engine.formulaKeys.length, uncertainties.length, values.length, draws);

  const keys = new Set();
  for (const { sheet, cell } of [...uncertainties.map(({ input }) => input), ...(decision ? [decision] : [])]) {
    const name = sheet.toLowerCase();
    const key = name + '!' + cell;
    const modelCell = sheets.find(candidate => candidate.name.toLowerCase() === name)?.cells[cell];
    if (!modelCell || modelCell.formula !== undefined || !Number.isFinite(modelCell.value)) {
      throw Error(sheet + '!' + cell + ' must be an editable numeric workbook input.');
    }
    if (keys.has(key)) throw Error('Use a distinct workbook cell for each uncertainty and decision input.');
    keys.add(key);
  }

  const samples = uncertainties.map(() => new Float64Array(draws));
  const batch = Math.ceil(draws / 20);
  const series = values.map(value => ({ value, outcomes: new Float64Array(draws), invalid: 0 }));
  const overrides = uncertainties.map(({ input }) => ({ ...input, value: 0 }));
  if (decision) overrides.push({ ...decision, value: 0 });
  for (let index = 0; index < draws; index++) {
    for (let i = 0; i < samplers.length; i++) samples[i][index] = overrides[i].value = samplers[i]();
    for (const alternative of series) {
      if (decision) overrides[samplers.length].value = alternative.value;
      let outcome;
      try { outcome = engine.run(overrides).get(output); }
      catch { /* The workbook evaluator rejected this trial. */ }
      if (!Number.isFinite(outcome)) {
        alternative.invalid++;
        alternative.outcomes[index] = NaN;
      } else alternative.outcomes[index] = outcome;
    }
    if ((index + 1) % batch === 0 || index + 1 === draws) progress(index + 1);
  }
  const result = { seed, draws, samplingVersion, series };
  if (series.every(({ invalid }) => invalid === 0)) addSensitivity(result, samples);
  return result;
}
