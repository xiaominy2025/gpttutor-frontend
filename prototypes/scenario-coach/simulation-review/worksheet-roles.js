import { keyOf } from '../mapped-analysis.js';

export const worksheetRoles = {
  decision: 'Decision variable',
  uncertain: 'Uncertain variable',
  parameter: 'Distribution parameter',
  outcome: 'Simulated outcome',
};

export function roleHighlights(mapping, distributions) {
  const roles = new Map();
  function add(reference, role) {
    if (!reference) return;
    const key = keyOf(reference);
    const existing = roles.get(key) ?? [];
    if (!existing.includes(role)) roles.set(key, [...existing, role]);
  }
  for (const { input } of mapping.inputs) add(input, 'decision');
  for (const { input } of mapping.variables) {
    add(input, 'uncertain');
    if (input) {
      const sources = distributions[keyOf(input)]?.sources ?? {};
      for (const source of Object.values(sources)) add(source, 'parameter');
    }
  }
  for (const reference of mapping.objective?.cells ?? []) add(reference, 'outcome');
  return roles;
}
