import { keyOf, suggestMappings } from './mapped-analysis.js';

const column = (cell) => cell.match(/^[A-Z]+/)[0];
const net = /profit change|incremental profit|net benefit|profit difference/i;

export function proposedMapping(discovery, sheets) {
  const old = suggestMappings(discovery);
  const sheet = sheets.find(({ name }) => name === discovery.sheet);
  const difference = (discovery.outputs ?? []).find(({ label, cells }) =>
    net.test(label) && cells.length === 1 && /^\$?[A-Z]+\$?\d+\s*-\s*\$?[A-Z]+\$?\d+$/i.test(sheet.cells[cells[0]]?.formula ?? ''));
  const terms = difference && sheet.cells[difference.cells[0]].formula.replaceAll('$', '').toUpperCase().match(/[A-Z]+\d+/g);
  const sameRole = (a, b) => a.label.trim().toLowerCase() === b.label.trim().toLowerCase();
  const benchmarkInputs = new Set();
  if (terms && column(terms[0]) !== column(terms[1])) {
    for (const row of discovery.decisions) if (column(row.cell) === column(terms[1]) &&
      discovery.decisions.some((other) => column(other.cell) === column(terms[0]) && sameRole(row, other))) {
      benchmarkInputs.add(row.cell);
    }
  }
  const remaining = discovery.decisions.filter(({ cell }) => !benchmarkInputs.has(cell));
  const inputs = old.inputs.filter(({ input }) => {
    const model = remaining.find(({ cell }) => cell === input.cell);
    return model && remaining.filter((entry) => sameRole(entry, model)).length === 1;
  });
  const matchColumn = terms ? column(terms[0]) : null;
  const single = (item) => ({ label: item.label ?? null,
    cells: [item.cells.length <= 1 ? item.cells[0] : matchColumn && item.cells.find((ref) => ref && column(ref.cell) === matchColumn)].filter(Boolean) });
  const objective = difference ? { label: difference.labelCell ? { sheet: discovery.sheet, cell: difference.labelCell } : null,
    cells: [{ sheet: discovery.sheet, cell: difference.cells[0] }] } : single(old.objective);
  return { variables: old.variables, scenarios: old.scenarios, inputs, objective,
    secondary: old.secondary.map(single).filter(({ cells }) => cells.length), direction: difference ? 'max' : old.direction };
}

export function migrateDecision(mapping, selected) {
  const alternative = mapping.alternatives[selected];
  if (!alternative) throw Error('Choose the proposed decision to carry forward.');
  const measure = ({ cells, label, paired }) => ({ label, cells: [cells[paired || cells.length > 1 ? alternative.slot : 0]].filter(Boolean) });
  return { variables: mapping.variables, scenarios: mapping.scenarios, direction: mapping.direction,
    inputs: mapping.inputs.filter(({ input }) => alternative.sources[keyOf(input)]),
    objective: measure(mapping.objective), secondary: mapping.secondary.map(measure) };
}
