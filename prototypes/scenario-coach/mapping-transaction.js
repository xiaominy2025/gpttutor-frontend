import { keyOf } from './mapped-analysis.js';

export function validateUniqueInputs(mapping) {
  const keys = [...mapping.variables, ...mapping.inputs].flatMap(({ input }) => input ? [keyOf(input)] : []);
  if (new Set(keys).size !== keys.length) throw Error('The final configuration contains a duplicate Excel input.');
}

export function replaceInputs(mapping, replacements) {
  const variables = [...mapping.variables], inputs = [...mapping.inputs];
  for (const { group, index, ref } of replacements) {
    const list = group === 'variables' ? variables : inputs;
    list[index] = { ...list[index], input: ref };
  }
  const destinations = new Map(mapping.variables.flatMap(({ input }, i) =>
    input ? [[keyOf(input), keyOf(variables[i].input)]] : []));
  const next = { ...mapping, variables, inputs, scenarios: mapping.scenarios.map((item) => ({ ...item,
    sources: Object.fromEntries(Object.entries(item.sources).map(([key, ref]) => [destinations.get(key) ?? key, ref])),
  })) };
  validateUniqueInputs(next);
  return next;
}

export function trackPrimary(before, after, confirmed) {
  const prior = before.primaryChosen ?? confirmed;
  const unchanged = keyOf(before.objective.cells[0]) === keyOf(after.objective.cells[0])
    && keyOf(before.objective.label) === keyOf(after.objective.label);
  return { ...after, primaryChosen: prior && unchanged };
}
