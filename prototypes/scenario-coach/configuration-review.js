import { keyOf } from './mapped-analysis.js';

export function relatedReview(before, after) {
  const ids = [];
  const check = (table, prior, next, rowOffset, input) => next.forEach((item, i) => {
    if (!prior[i]) return;
    const row = i + rowOffset;
    if (keyOf(input(prior[i])) !== keyOf(input(item))) ids.push(table + ':' + row + ':0');
    if (keyOf(prior[i].label) !== keyOf(item.label)) ids.push(table + ':' + row + ':1');
  });
  check('scenarios', before.variables, after.variables, 1, (item) => item.input);
  check('decisions', before.inputs, after.inputs, 0, (item) => item.input);
  check('outputs', [before.objective, ...before.secondary], [after.objective, ...after.secondary], 0, (item) => item.cells[0]);
  return ids;
}

export function promoteObjective(mapping, index) {
  const objective = mapping.secondary[index];
  if (!objective) return mapping;
  return { ...mapping, objective, primaryChosen: true, secondary: mapping.secondary.flatMap((item, i) =>
    i !== index ? [item] : mapping.objective.removed ? [] : [mapping.objective]) };
}

export function singlePrimaryIndex(mapping, isNumeric) {
  const valid = [mapping.objective, ...mapping.secondary].flatMap((item, index) =>
    !item.removed && item.cells[0] && isNumeric(item.cells[0]) ? [index] : []);
  return valid.length === 1 ? valid[0] : -1;
}

export function selectSinglePrimary(mapping, isNumeric) {
  const index = singlePrimaryIndex(mapping, isNumeric);
  if (index < 0) return mapping;
  return index === 0 ? { ...mapping, primaryChosen: true } : promoteObjective(mapping, index - 1);
}

export function carryReview(ids, before, after) {
  const rows = (mapping, table) => table === 'scenarios' ? mapping.variables
    : table === 'decisions' ? mapping.inputs : [mapping.objective, ...mapping.secondary];
  return ids.flatMap((id) => {
    const [table, row, col] = id.split(':');
    const offset = Number(table === 'scenarios');
    const index = rows(after, table).indexOf(rows(before, table)[Number(row) - offset]);
    const scenarioColumn = table === 'scenarios' && Number(col) >= 2 && before.scenarios.length !== after.scenarios.length;
    const column = scenarioColumn ? after.scenarios.indexOf(before.scenarios[Number(col) - 2]) + 2 : Number(col);
    return index < 0 || (scenarioColumn && column < 2) ? [] : [table + ':' + (index + offset) + ':' + column];
  });
}
