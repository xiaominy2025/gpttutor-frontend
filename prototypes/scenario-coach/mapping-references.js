import { keyOf } from './mapped-analysis.js';
import { columnName } from './workbook.js';

function location(cell) {
  const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(cell);
  return { row: Number(row), col: [...letters].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0) };
}

// Optimization's qualified reference syntax, expanded to Scenario's per-cell mappings.
export function parseMappingReferences(value, sheet, sheets) {
  const tokens = value.match(/(?:'(?:[^']|'')*'|[^',])+/g) ?? [];
  if (!tokens.length || tokens.join(',').replace(/\s/g, '') !== value.replace(/\s/g, '')) {
    throw Error('Enter cell references separated by commas.');
  }
  const refs = new Map();
  for (const token of tokens) {
    const match = token.trim().match(/^(?:(?:'((?:[^']|'')*)'|([^!]+))!)?(\$?[a-z]{1,3}\$?[1-9]\d{0,6}(?::\$?[a-z]{1,3}\$?[1-9]\d{0,6})?)$/i);
    if (!match) throw Error('Enter a valid worksheet cell or contiguous range.');
    const name = match[1]?.replaceAll("''", "'") ?? match[2]?.trim() ?? sheet;
    const tab = sheets.find(item => item.name.toLowerCase() === name.toLowerCase());
    if (!tab) throw Error('Unknown worksheet ' + name + '.');
    const [first, last = first] = match[3].replaceAll('$', '').toUpperCase().split(':').map(location);
    const top = Math.min(first.row, last.row), bottom = Math.max(first.row, last.row);
    const left = Math.min(first.col, last.col), right = Math.max(first.col, last.col);
    if (bottom > 1048576 || right > 16384) throw Error('Reference is outside Excel worksheet bounds.');
    if ((bottom - top + 1) * (right - left + 1) > 500) throw Error('Select up to 500 cells.');
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        const ref = { sheet: tab.name, cell: columnName(col) + row };
        const key = keyOf(ref);
        if (refs.has(key)) throw Error('Select distinct worksheet cells.');
        refs.set(key, ref);
        if (refs.size > 500) throw Error('Select up to 500 cells.');
      }
    }
  }
  return [...refs.values()];
}

export function formatMappingReferences(refs, sheet) {
  const qualify = (name, cell) => name === sheet ? cell : "'" + name.replaceAll("'", "''") + "'!" + cell;
  if (refs.length > 1 && refs.every(ref => ref.sheet === refs[0].sheet)) {
    const first = location(refs[0].cell), last = location(refs.at(-1).cell);
    const width = last.col - first.col + 1;
    if (width > 0 && refs.length === width * (last.row - first.row + 1) && refs.every((ref, index) =>
      ref.cell === columnName(first.col + index % width) + (first.row + Math.floor(index / width)))) {
      return qualify(refs[0].sheet, refs[0].cell + ':' + refs.at(-1).cell);
    }
  }
  return refs.map(ref => qualify(ref.sheet, ref.cell)).join(', ');
}
