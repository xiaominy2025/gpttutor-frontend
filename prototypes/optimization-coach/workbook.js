import { translateShared } from './formula.js';
import { unzipSync, strFromU8 } from 'fflate';

export function readWorkbook(bytes) {
  let expanded = 0;
  const incompatible = new Set();
  const parts = unzipSync(bytes, { filter: ({ name, originalSize }) => {
    if (/^xl\/externalLinks\//i.test(name)) incompatible.add('External workbook links are unsupported.');
    if (/^xl\/vbaProject\.bin$/i.test(name)) incompatible.add('Macro-enabled workbooks are unsupported.');
    if (/^xl\/(?:connections\.xml|queryTables\/)/i.test(name)) incompatible.add('External data connections are unsupported.');
    if (!/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|styles\.xml|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name)) return false;
    expanded += originalSize;
    if (expanded > 12_000_000) throw Error('Workbook XML exceeds the inspection limit.');
    return true;
  } });
  const parse = (name) => {
    if (!parts[name]) throw Error('Workbook is missing a supported Excel XML part.');
    const xml = new DOMParser().parseFromString(strFromU8(parts[name]), 'application/xml');
    if (xml.querySelector('parsererror')) throw Error('Invalid workbook XML.');
    return xml;
  };
  const nodes = (node, tag) => [...node.getElementsByTagNameNS('*', tag)];
  const texts = (node) => nodes(node, 't').map((item) => item.textContent).join('');
  const strings = parts['xl/sharedStrings.xml'] ? nodes(parse('xl/sharedStrings.xml'), 'si').map(texts) : [];
  const relationships = Object.fromEntries(nodes(parse('xl/_rels/workbook.xml.rels'), 'Relationship')
    .map((item) => [item.getAttribute('Id'), item.getAttribute('Target')]));
  const book = parse('xl/workbook.xml');
  if (['1', 'true'].includes(nodes(book, 'calcPr')[0]?.getAttribute('iterate'))) {
    incompatible.add('Iterative calculations are unsupported.');
  }
  const names = nodes(book, 'definedName').filter((item) => !item.getAttribute('name').startsWith('_xlnm.')).map((item) => ({
    name: item.getAttribute('name'), target: item.textContent,
    scope: item.hasAttribute('localSheetId') ? Number(item.getAttribute('localSheetId')) : null,
  }));
  const styles = parts['xl/styles.xml'] ? parse('xl/styles.xml') : null;
  const formats = styles ? Object.fromEntries(nodes(styles, 'numFmt').map((item) => [
    item.getAttribute('numFmtId'), item.getAttribute('formatCode'),
  ])) : {};
  const cellStyles = styles ? [...(nodes(styles, 'cellXfs')[0]?.children ?? [])].map((item) =>
    Number(item.getAttribute('numFmtId'))) : [];
  const sheets = nodes(book, 'sheet');
  if (sheets.length > 20) throw Error('Workbook exceeds the worksheet inspection limit.');
  let cellCount = 0;
  return sheets.map((sheet, index) => {
    const target = relationships[sheet.getAttribute('r:id')];
    if (!target) throw Error('A worksheet relationship is missing.');
    const xml = parse(target.startsWith('/') ? target.slice(1) : 'xl/' + target);
    const entries = nodes(xml, 'c');
    cellCount += entries.length;
    if (cellCount > 40_000) throw Error('Workbook exceeds the cell inspection limit.');
    const shared = new Map();
    for (const cell of entries) {
      const formula = nodes(cell, 'f')[0];
      if (formula?.getAttribute('t') === 'shared' && formula.textContent) {
        shared.set(formula.getAttribute('si'), { source: formula.textContent, anchor: cell.getAttribute('r') });
      }
    }
    const cells = Object.fromEntries(entries.filter((item) => /^[A-Z]{1,3}[1-9]\d{0,6}$/.test(item.getAttribute('r'))).map((item) => {
      const raw = nodes(item, 'v')[0]?.textContent;
      const type = item.getAttribute('t');
      const value = type === 's' ? strings[Number(raw)] : type === 'inlineStr' ? texts(item)
        : raw === undefined ? '' : type && type !== 'n' ? raw : Number(raw);
      const formatId = cellStyles[Number(item.getAttribute('s') ?? 0)];
      const format = formats[formatId] ?? ({ 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00',
        5: '$#,##0', 6: '$#,##0', 7: '$#,##0.00', 8: '$#,##0.00', 9: '0%', 10: '0.00%',
        37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00' })[formatId] ?? '';
      const formula = nodes(item, 'f')[0];
      let source = formula?.textContent;
      let formulaType = formula?.getAttribute('t');
      if (formulaType === 'shared') {
        const master = shared.get(formula.getAttribute('si'));
        try {
          if (master) {
            source ||= translateShared(master.source, master.anchor, item.getAttribute('r'));
            formulaType = 'normal';
          }
        } catch {
          // Preserve the unsupported type if this cell is selected later.
        }
      }
      return [item.getAttribute('r'), { value, format, formula: source, formulaType, error: type === 'e' }];
    }));
    const rowCount = Math.max(1, ...Object.keys(cells).map((key) => Number(key.match(/\d+$/)[0])));
    const colCount = Math.max(1, ...Object.keys(cells).map((key) => [...key.match(/^[A-Z]+/)[0]]
      .reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0)));
    if (rowCount * colCount > 25_000) throw Error('Worksheet exceeds the visible grid inspection limit.');
    const scenarios = nodes(xml, 'scenario').map((item) => ({
      name: item.getAttribute('name'),
      values: Object.fromEntries(nodes(item, 'inputCells').filter((input) => {
        const value = input.getAttribute('val');
        return input.hasAttribute('r') && value?.trim() && Number.isFinite(Number(value));
      }).map((input) => [input.getAttribute('r').replaceAll('$', ''), Number(input.getAttribute('val'))])),
    }));
    const widths = nodes(xml, 'col').flatMap((column) => {
      const first = Number(column.getAttribute('min')), last = Number(column.getAttribute('max'));
      const width = Number(column.getAttribute('width'));
      return first > 0 && last >= first && width > 0 ? [{ first, last, width }] : [];
    });
    const defaultWidth = Number(nodes(xml, 'sheetFormatPr')[0]?.getAttribute('defaultColWidth')) || 8.43;
    return { name: sheet.getAttribute('name'), cells, rowCount, colCount, widths, defaultWidth, scenarios, incompatible: [...incompatible],
      names: names.filter((item) => item.scope === null || item.scope === index) };
  });
}

export function columnName(index) {
  return index <= 26 ? String.fromCharCode(64 + index)
    : columnName(Math.floor((index - 1) / 26)) + columnName((index - 1) % 26 + 1);
}
