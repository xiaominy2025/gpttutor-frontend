import { addressOf, keyOf } from './mapped-analysis.js';
import { validateUniqueInputs } from './mapping-transaction.js';
import { columnName } from './workbook.js';

export const addCategories = {
  variables: { label: 'Scenario variables', limit: 12 },
  inputs: { label: 'Decision variables', limit: 12 },
  outputs: { label: 'Decision outcomes', limit: 6 },
  scenarios: { label: 'Scenarios', limit: 20 },
};

export function countMappings(mapping, category) {
  return category === 'outputs'
    ? mapping.secondary.length + Number(Boolean(mapping.objective.cells[0] && !mapping.objective.removed))
    : mapping[category].length;
}

export function appendMappings(mapping, category, refs, resolve, inspect) {
  if (!refs.length) throw Error('Select at least one worksheet cell.');
  const limit = addCategories[category].limit;
  if (countMappings(mapping, category) + refs.length > limit) {
    throw Error('This category supports up to ' + limit + ' mapped cells.');
  }
  if (category === 'scenarios') {
    const [name] = refs;
    const value = resolve(name);
    if (refs.length !== 1 || typeof value !== 'string' || !value.trim()) {
      throw Error('Select one worksheet text cell for the shared scenario name.');
    }
    if (mapping.scenarios.some(item => keyOf(item.name) === keyOf(name))) {
      throw Error(addressOf(name) + ' is already mapped as a scenario name.');
    }
    return { ...mapping, scenarios: [...mapping.scenarios, { name, sources: {} }] };
  }
  const outcomes = category === 'outputs';
  const mapped = new Set((outcomes
    ? [mapping.objective, ...mapping.secondary].filter(item => !item.removed).flatMap(item => item.cells)
    : [...mapping.variables, ...mapping.inputs].map(item => item.input)).filter(Boolean).map(keyOf));
  const rows = refs.map(ref => {
    const cell = inspect(ref);
    if (!cell || !Number.isFinite(resolve(ref)) || (!outcomes && cell.formula !== undefined)) {
      throw Error(addressOf(ref) + (outcomes ? ' must have a numeric result.' : ' must be an editable numeric input.'));
    }
    if (mapped.has(keyOf(ref))) throw Error(addressOf(ref) + ' is already mapped in this role.');
    mapped.add(keyOf(ref));
    const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(ref.cell);
    const column = [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
    const nearby = column > 1 ? { sheet: ref.sheet, cell: columnName(column - 1) + row } : null;
    const text = resolve(nearby);
    const label = typeof text === 'string' && text.trim() ? nearby : null;
    return outcomes ? { label, cells: [ref] } : { label, input: ref };
  });
  if (outcomes) {
    const useFirst = !mapping.objective.cells[0] || mapping.objective.removed;
    return { ...mapping, objective: useFirst ? rows[0] : mapping.objective,
      secondary: [...mapping.secondary, ...rows.slice(useFirst ? 1 : 0)] };
  }
  const next = { ...mapping, [category]: [...mapping[category], ...rows] };
  validateUniqueInputs(next);
  return next;
}

export function missingConfiguration(mapping, inspect) {
  if (!mapping.variables.length) return 'Add at least one scenario variable.';
  if (!mapping.scenarios.length) return 'Add at least one shared scenario.';
  if (!mapping.objective.cells[0]) return 'Map a primary decision outcome.';
  if (mapping.secondary.some(item => !item.cells[0])) return 'Map or remove unfinished decision outcomes.';
  if (mapping.inputs.some(item => !item.input)) return 'Map or remove unfinished decision variables.';
  for (const { input } of mapping.variables) {
    if (!input) return 'Map or remove unfinished scenario variables.';
    if (inspect(input)?.formula === undefined && mapping.scenarios.some(item => !item.sources[keyOf(input)])) {
      return 'Map a value for each scenario variable in every shared scenario.';
    }
  }
  return '';
}
