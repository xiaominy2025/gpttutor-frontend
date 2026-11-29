import { discover } from '../discovery.js';
import { proposedMapping } from '../proposed-decision.js';
import { columnName } from '../workbook.js';

const address = /^([A-Z]+)(\d+)$/;
const column = letters => [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);

export function initialSimulationMapping(sheets) {
  const discovered = discover(sheets);
  const mapping = proposedMapping(discovered, sheets);
  const model = sheets.find(({ name }) => name === discovered.sheet);
  const rows = new Map();
  for (const variable of mapping.variables) {
    if (!variable.label) { rows.set(variable.input.cell, variable); continue; }
    const [, labelColumn, labelRow] = address.exec(variable.label.cell);
    const [, inputColumn, inputRow] = address.exec(variable.input.cell);
    if (labelRow !== inputRow || column(inputColumn) <= column(labelColumn)) {
      rows.set(variable.input.cell, variable);
      continue;
    }
    const adjacent = columnName(column(labelColumn) + 1) + labelRow;
    const shown = model.cells[adjacent];
    if (!shown || (shown.formula === undefined && !Number.isFinite(shown.value))) {
      rows.set(variable.input.cell, variable);
      continue;
    }
    const key = variable.label.cell;
    if (variable.input.cell === adjacent && shown.formula === undefined) rows.set(key, variable);
    else if (!rows.has(key)) rows.set(key, { ...variable, input:null, displayedInput:{sheet:model.name, cell:adjacent} });
  }
  const variables = [...rows.values()];
  if (variables.every(({label}) => label?.sheet === model.name)) {
    variables.sort((a, b) => Number(address.exec(a.label.cell)[2]) - Number(address.exec(b.label.cell)[2]));
  }
  return { ...mapping, variables, scenarios:[], secondary:[] };
}
