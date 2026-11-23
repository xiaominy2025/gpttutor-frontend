import { dependencyCounts } from './discovery.js';
import { keyOf } from './mapped-analysis.js';

function coords(cell) {
  const [, letters, number] = /^([A-Z]+)(\d+)$/.exec(cell);
  return [Number(number), [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0)];
}

export function relatedVariableCells(sheets, ref, type, resolve) {
  const sheet = sheets.find(({ name }) => name === ref.sheet);
  if (!sheet) return [];
  const dependencies = dependencyCounts(sheets, sheet);
  const [row, column] = coords(ref.cell);
  const sameRow = Object.entries(sheet.cells).filter(([cell]) => coords(cell)[0] === row);
  const label = ([cell, data]) => data.formula === undefined &&
    typeof resolve({ sheet: sheet.name, cell }) === 'string' && resolve({ sheet: sheet.name, cell }).trim();
  const input = ([cell, data]) => data.formula === undefined && dependencies.has(cell) &&
    Number.isFinite(resolve({ sheet: sheet.name, cell }));
  const intervenes = (left, right, test) => sameRow.some((entry) => {
    const position = coords(entry[0])[1];
    return position > left && position < right && test(entry);
  });
  const candidates = sameRow.filter((entry) => {
    const position = coords(entry[0])[1], distance = position - column;
    if (type === 'label') return distance > 0 && distance <= 3 && input(entry) && !intervenes(column, position, label);
    return distance < 0 && distance >= -3 && dependencies.has(ref.cell) && label(entry) &&
      !intervenes(position, column, input);
  });
  return candidates.map(([cell]) => ({ sheet: sheet.name, cell }));
}

export function pairingAction(current, candidates) {
  if (!candidates.length || candidates.length === 1 && keyOf(candidates[0]) === keyOf(current)) return 'none';
  return candidates.length === 1 && !current ? 'apply' : 'suggest';
}
