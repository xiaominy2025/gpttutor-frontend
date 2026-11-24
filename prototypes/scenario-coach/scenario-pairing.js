import { keyOf } from './mapped-analysis.js';

const parts = (ref) => ref?.cell.match(/^([A-Z]+)(\d+)$/)?.slice(1);
const columnIndex = (column) => [...column].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
const normalize = (value) => typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, ' ') : '';

export function planScenarioMappings(before, after, sheets, resolve, explicit = new Set()) {
  const suggestions = [], review = [], cleared = [];
  for (const [index, variable] of after.variables.entries()) {
    const previous = before.variables[index];
    if (!variable.input || !previous || (keyOf(previous.input) === keyOf(variable.input) && keyOf(previous.label) === keyOf(variable.label))) continue;
    if (sheets.find(({ name }) => name === variable.input.sheet)?.cells[variable.input.cell]?.formula !== undefined) continue;
    for (const [i, scenario] of after.scenarios.entries()) {
      const id = 'scenarios:' + (index + 1) + ':' + (i + 2);
      if (explicit.has(id)) continue;
      const current = scenario.sources[keyOf(variable.input)];
      const ref = findAssumption(before, variable, scenario.name, i, sheets, resolve);
      if (ref && keyOf(ref) === keyOf(current)) { cleared.push(id); continue; }
      review.push(id);
      if (ref) suggestions.push({ id, role: 'Scenario assumption', ref, explicit: variable.input, previous: current,
        context: [resolve(variable.label) || variable.input.cell, resolve(scenario.name) || 'Scenario ' + (i + 1)].join(' · '),
        scenario: i, variable: index });
    }
  }
  return { suggestions, review, cleared };
}

export function planScenarioColumn(mapping, index, sheets, resolve, explicit) {
  const { name, sources } = mapping.scenarios[index];
  const heading = parts(name);
  if (!heading || mapping.scenarios.some((other, i) => i !== index && keyOf(other.name) === keyOf(name))) return [];
  const [column, headerRow] = heading;
  const peers = mapping.scenarios.flatMap((other, i) => {
    const location = parts(other.name);
    if (i === index || other.name?.sheet !== name.sheet || location?.[1] !== headerRow) return [];
    const rows = new Map(mapping.variables.flatMap(({ input }) => {
      const key = keyOf(input), source = other.sources[key], cell = parts(source);
      return input && source?.sheet === name.sheet && cell?.[0] === location[0] && Number(cell[1]) > Number(headerRow)
        ? [[key, cell[1]]] : [];
    }));
    return new Set(rows.values()).size >= 2 ? [rows] : [];
  });
  return mapping.variables.flatMap(({ input, label }, variable) => {
    const id = 'scenarios:' + (variable + 1) + ':' + (index + 2);
    if (!input || explicit.has(id) || sheets.find(({ name }) => name === input.sheet)?.cells[input.cell]?.formula !== undefined) return [];
    const key = keyOf(input);
    const rows = new Set(peers.map((peer) => peer.get(key)).filter(Boolean));
    if (rows.size !== 1) return [];
    const ref = { sheet: name.sheet, cell: column + [...rows][0] };
    const previous = sources[key];
    if (!Number.isFinite(resolve(ref)) || keyOf(previous) === keyOf(ref)) return [];
    return [{ id, role: 'Scenario assumption', ref, explicit: name, previous, scenario: index, variable,
      context: (resolve(label) || input.cell) + ' · ' + resolve(name) }];
  });
}

function findAssumption(before, variable, header, scenarioIndex, sheets, resolve) {
  const heading = parts(header), input = parts(variable.input);
  if (!heading || !input || !normalize(resolve(header))) return null;
  const [col, top] = heading, [inputCol, inputRow] = input;
  const sheet = sheets.find(({ name }) => name === header.sheet);
  if (!sheet) return null;
  const oldScenario = before.scenarios[scenarioIndex];
  const anchors = before.variables.flatMap(({ input }) => {
    const source = oldScenario?.sources[keyOf(input)], location = parts(source);
    return source?.sheet === sheet.name && location?.[0] === col && Number(location[1]) > Number(top)
      ? [Number(location[1])] : [];
  });
  if (new Set(anchors).size < 2) return null;
  const label = normalize(resolve(variable.label));
  const labeledRows = new Set();
  const lastMeasuredRow = Math.max(...anchors);
  for (const [cell, data] of Object.entries(sheet.cells)) {
    const location = parts({ cell });
    if (!location || data.formula !== undefined) continue;
    const text = normalize(resolve({ sheet: sheet.name, cell }));
    if (!text || (text !== label && (variable.input.sheet === sheet.name ||
      text.replaceAll('$', '') !== normalize(variable.input.cell)))) continue;
    const [labelCol, labelRow] = location, row = Number(labelRow);
    if (row > Number(top) && row <= lastMeasuredRow + 2 && columnIndex(labelCol) < columnIndex(col)) labeledRows.add(row);
  }
  const sharedInputColumn = before.scenarios.some(({ name }) => name?.sheet === sheet.name && parts(name)?.[0] === inputCol);
  if (variable.input.sheet === sheet.name && sharedInputColumn &&
    (Number(inputRow) <= Number(top) || Number(inputRow) > lastMeasuredRow + 2)) return null;
  const directRow = variable.input.sheet === sheet.name && sharedInputColumn && Number(inputRow) > Number(top) &&
    Number(inputRow) <= lastMeasuredRow + 2 ? Number(inputRow) : null;
  if (labeledRows.size > 1 || (directRow && labeledRows.size && !labeledRows.has(directRow))) return null;
  const row = [...labeledRows][0] ?? directRow;
  const ref = row ? { sheet: sheet.name, cell: col + row } : null;
  return ref && Number.isFinite(resolve(ref)) ? ref : null;
}

export function applyScenarioMappings(mapping, suggestions) {
  const scenarios = mapping.scenarios.map((scenario) => ({ ...scenario, sources: { ...scenario.sources } }));
  for (const { scenario, variable, ref } of suggestions) {
    scenarios[scenario].sources[keyOf(mapping.variables[variable].input)] = ref;
  }
  return { ...mapping, scenarios };
}
