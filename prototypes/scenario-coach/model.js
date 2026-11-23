import { prepareEdits } from './edits.js';

export const workbookHash = '2998115abd77888ab5fc2d3248d81b60f2ee6c428bfcac29338546ec92f0892b';
export const workbookSizeLimit = 2_000_000;
export const variables = {
  B8: 'Demand change',
  B9: 'Unit price change',
  B10: 'Unit variable cost change',
  B11: 'Fixed cost change',
};
export const outputs = {
  16: 'Demand',
  17: 'Units sold',
  18: 'Unit price',
  19: 'Revenue',
  22: 'Machine count',
  23: 'Capacity per machine',
  24: 'Production capacity',
  26: 'Volume served',
  29: 'Variable cost per unit',
  30: 'Total variable cost',
  33: 'Fixed cost per machine',
  34: 'Machine fixed cost',
  35: 'Overhead',
  36: 'Total fixed cost',
  38: 'Total cost',
  39: 'Operating profit',
};
export const initialSettings = {
  alternatives: { C43: 4, D43: 0 },
  scenarios: [
    { name: 'Likely case', B8: 0.06, B9: 0.02, B10: 0.02, B11: 0.02 },
    { name: 'Worst', B8: 0.02, B9: 0.01, B10: 0.01, B11: 0.01 },
    { name: 'Best', B8: 0.08, B9: 0.04, B10: 0.04, B11: 0.04 },
  ],
  objective: '39',
  direction: 'max',
  secondary: ['19', '38'],
  reference: 0,
  demandRange: { low: 0, high: 0.12 },
};

export async function validateWorkbook(bytes) {
  if (bytes.byteLength > workbookSizeLimit) throw Error('Workbook exceeds the 2 MB local limit.');
  const hash = Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes)),
    (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== workbookHash) {
    throw Error('Unsupported workbook. Upload the verified Capital planning model. Other formulas, edited workbook files, macros, external links, and iterative models are outside this prototype’s supported scope.');
  }
}

export function validateSettings(s) {
  if (!s || !['max', 'min'].includes(s.direction) || !Object.hasOwn(outputs, s.objective)
    || !Array.isArray(s.secondary) || s.secondary.length > 4 || new Set(s.secondary).size !== s.secondary.length
    || s.secondary.some((key) => !Object.hasOwn(outputs, key) || key === s.objective)
    || !Array.isArray(s.scenarios) || s.scenarios.length < 1 || s.scenarios.length > 20
    || !Number.isInteger(s.reference) || s.reference < 0 || s.reference >= s.scenarios.length) {
    throw Error('Select a valid objective, reference scenario and up to four distinct secondary outputs.');
  }
  if (s.confirmedSetup !== undefined) {
    const { sheet, variables: mappings } = s.confirmedSetup ?? {};
    if (typeof sheet !== 'string' || !Array.isArray(mappings) || !mappings.length ||
      mappings.some((item) => !item || !Object.hasOwn(variables, item.cell) || typeof item.label !== 'string' || !item.label.trim()) ||
      new Set(mappings.map(({ cell }) => cell)).size !== mappings.length) {
      throw Error('The confirmed worksheet mappings are invalid.');
    }
  }
  for (const cell of ['C43', 'D43']) {
    const count = s.alternatives?.[cell];
    if (!Number.isInteger(count) || count < 0 || count > 1000) {
      throw Error('Each alternative must add a whole number of machines between 0 and 1,000.');
    }
  }
  const names = new Set();
  for (const scenario of s.scenarios) {
    const name = typeof scenario?.name === 'string' ? scenario.name.trim() : '';
    if (!name || name.length > 60 || names.has(name.toLowerCase())) {
      throw Error('Use distinct scenario names of 1–60 characters.');
    }
    names.add(name.toLowerCase());
    for (const key of Object.keys(variables)) {
      const value = scenario[key];
      if (!Number.isFinite(value) || value < -1 || value > 10) {
        throw Error('Scenario changes must be between −100% and 1,000%.');
      }
    }
  }
  const { low, high } = s.demandRange ?? {};
  if (!Number.isFinite(low) || !Number.isFinite(high) || low < -1 || high > 10 || low >= high) {
    throw Error('Set a demand range from −100% to 1,000%, with the lower bound below the upper bound.');
  }
  if (s.modelEdits !== undefined) {
    const evaluate = prepareEdits(s.modelEdits);
    for (const scenario of s.scenarios) evaluate(scenario, s.alternatives);
  }
}

// Cell addresses mirror the verified workbook. Each call starts from its original constants.
export function calculate({ B8, B9, B10, B11 }, { C43, D43 }, edits) {
  if (edits && Object.keys(edits).length) return prepareEdits(edits)({ B8, B9, B10, B11 }, { C43, D43 });
  const cells = {
    B16: 700000, B18: 250, B22: 70, B23: 10000, B29: 150, B33: 720000, B35: 4000000,
    B8, B9, B10, B11, C43, D43,
  };
  for (const column of ['B', 'C', 'D']) {
    const get = (row) => cells[column + row];
    const set = (row, value) => { cells[column + row] = value; };
    if (column !== 'B') {
      set(16, cells.B16 * (1 + B8));
      set(18, cells.B18 * (1 + B9));
      set(22, cells.B22 + get(43));
      set(23, cells.B23);
      set(29, cells.B29 * (1 + B10));
      set(33, cells.B33 * (1 + B11));
      set(35, (column === 'C' ? cells.B35 : cells.C35) * (1 + B11));
    }
    set(24, get(23) * get(22));
    set(26, Math.min(get(24), get(16)));
    set(17, get(26));
    set(19, get(17) * get(18));
    set(30, get(26) * get(29));
    set(34, get(22) * get(33));
    set(36, get(34) + get(35));
    set(38, get(36) + get(30));
    set(39, get(19) - get(38));
  }
  cells.C45 = `${C43} additional machines`;
  cells.C46 = cells.C34 - cells.D34;
  cells.C47 = cells.C39 - cells.D39;
  cells.C48 = cells.C46 === 0 ? null : cells.C47 / cells.C46;
  return cells;
}

export function equivalent(left, right) {
  return Math.abs(left - right) <= Math.max(1e-8, 1e-12 * Math.max(Math.abs(left), Math.abs(right)));
}

export function analyze(s) {
  validateSettings(s);
  const assessment = (value, inputs) => {
    const cells = calculate(inputs, s.alternatives, s.modelEdits);
    return [cells['C' + value], cells['D' + value]];
  };
  const rows = s.scenarios.map((scenario) => {
    const cells = calculate(scenario, s.alternatives, s.modelEdits);
    const values = [cells['C' + s.objective], cells['D' + s.objective]];
    const [c, d] = values;
    return { name: scenario.name, values, cells,
      winner: equivalent(c, d) ? 'Tie' : (s.direction === 'max' ? c > d : c < d) ? 'C' : 'D' };
  });
  const reference = s.scenarios[s.reference];
  const { low, high } = s.demandRange;
  const sensitivity = Object.entries(variables).map(([cell, label]) => {
    const entered = s.scenarios.map((scenario) => scenario[cell]);
    const from = cell === 'B8' ? low : Math.min(...entered);
    const to = cell === 'B8' ? high : Math.max(...entered);
    const start = assessment(s.objective, { ...reference, [cell]: from });
    const end = assessment(s.objective, { ...reference, [cell]: to });
    return { cell, label, from, to, start, end,
      impact: Math.max(...start.map((value, index) => Math.abs(end[index] - value))) };
  }).sort((a, b) => b.impact - a.impact);

  if (s.modelEdits && Object.keys(s.modelEdits).length) {
    return { rows, sensitivity, capacityBoundaries: [], crossovers: [], tieIntervals: [] };
  }

  // With only B8 changing, each objective is piecewise affine. MIN changes slope at these demand caps.
  const cuts = ['C43', 'D43'].map((key) => s.alternatives[key] / 70);
  const points = [...new Set([low, ...cuts.filter((cut) => low < cut && cut < high), high])].sort((a, b) => a - b);
  const difference = (demand) => {
    const [c, d] = assessment(s.objective, { ...reference, B8: demand });
    return equivalent(c, d) ? 0 : c - d;
  };
  const crossovers = [];
  const tieIntervals = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const left = difference(a);
    const right = difference(b);
    if (!left && !right) {
      if (tieIntervals.at(-1)?.[1] === a) tieIntervals.at(-1)[1] = b;
      else tieIntervals.push([a, b]);
    } else if (!left) crossovers.push(a);
    else if (!right) crossovers.push(b);
    else if (Math.sign(left) !== Math.sign(right)) crossovers.push(a + (b - a) * left / (left - right));
  }
  return { rows, sensitivity, capacityBoundaries: [...new Set(cuts)].sort((a, b) => a - b),
    crossovers: [...new Set(crossovers)].filter((x) => !tieIntervals.some(([a, b]) => a <= x && x <= b)),
    tieIntervals };
}
