import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';

const columnName = index => index <= 26 ? String.fromCharCode(64 + index)
  : columnName(Math.floor((index - 1) / 26)) + columnName((index - 1) % 26 + 1);

const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships';
const ct = 'http://schemas.openxmlformats.org/package/2006/content-types';
const cellType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';
const descendants = (node, tag) => [...node.getElementsByTagNameNS('*', tag)];
const element = (parent, ns, tag, attributes = {}, value) => {
  const document = parent.ownerDocument ?? parent;
  const node = document.createElementNS(ns, tag);
  for (const [key, entry] of Object.entries(attributes)) node.setAttribute(key, entry);
  if (value !== undefined) node.textContent = value;
  parent.append(node);
  return node;
};

function targetPath(target) {
  return target.startsWith('/') ? target.slice(1) : 'xl/' + target;
}
function locateCell(xml, address) {
  const rowNumber = Number(address.match(/\d+$/)[0]);
  const data = descendants(xml, 'sheetData')[0];
  const rows = descendants(data, 'row');
  let row = rows.find((item) => Number(item.getAttribute('r')) === rowNumber);
  if (!row) {
    row = element(data, main, 'row', { r: rowNumber });
    const following = rows.find((item) => Number(item.getAttribute('r')) > rowNumber);
    if (following) data.insertBefore(row, following);
  }
  const existing = descendants(row, 'c');
  let cell = existing.find((item) => item.getAttribute('r') === address);
  if (!cell) {
    cell = element(row, main, 'c', { r: address });
    const col = address.match(/^[A-Z]+/)[0];
    const following = existing.find((item) => {
      const other = item.getAttribute('r').match(/^[A-Z]+/)[0];
      return other.length > col.length || other.length === col.length && other > col;
    });
    if (following) row.insertBefore(cell, following);
  }
  return cell;
}

function setValue(cell, value, formula, preserveFormula = false) {
  for (const node of [...cell.children]) if (['v', 'is'].includes(node.localName) || node.localName === 'f' && !preserveFormula) node.remove();
  cell.removeAttribute('t');
  if (formula !== undefined && !preserveFormula) element(cell, main, 'f', {}, formula.replace(/^=/, ''));
  if (value === undefined) return;
  if (typeof value === 'number') element(cell, main, 'v', {}, value);
  else if (value === null) {
    cell.setAttribute('t', 'e');
    element(cell, main, 'v', {}, '#DIV/0!');
  } else if (formula !== undefined) {
    cell.setAttribute('t', 'str');
    element(cell, main, 'v', {}, value);
  } else {
    cell.setAttribute('t', 'inlineStr');
    const text = element(element(cell, main, 'is'), main, 't', {}, value);
    text.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
  }
}

export function buildWorkbookExport(bytes, edits, checked, reports = []) {
  if (!edits.length && !reports.length) return bytes;
  let expanded = 0;
  const parts = unzipSync(bytes, { filter: ({ originalSize }) => {
    expanded += originalSize;
    if (expanded > 32_000_000) throw Error('Workbook exceeds the Excel export expansion limit.');
    return true;
  } });
  const parser = new DOMParser();
  const parse = (path) => parser.parseFromString(strFromU8(parts[path]), 'application/xml');
  const serialize = (path, xml) => { parts[path] = strToU8(new XMLSerializer().serializeToString(xml)); };
  const bookPath = 'xl/workbook.xml', relPath = 'xl/_rels/workbook.xml.rels';
  const book = parse(bookPath), rel = parse(relPath);
  const rels = new Map(descendants(rel, 'Relationship').map((item) => [item.getAttribute('Id'), item]));
  const sheets = descendants(book, 'sheet');
  if (edits.length) for (const sheet of sheets) {
    const name = sheet.getAttribute('name');
    const model = checked.sheets.find((item) => item.name === name);
    const path = targetPath(rels.get(sheet.getAttributeNS(office, 'id')).getAttribute('Target'));
    const xml = parse(path);
    const changed = new Set(edits.filter(entry => entry.sheet === name).map(({ cell }) => cell));
    for (const cell of changed) {
      const item = model.cells[cell];
      setValue(locateCell(xml, cell), checked.current.get({ sheet: name, cell }), item.formula);
    }
    for (const [cell, item] of Object.entries(model.cells)) {
      if (item.formula === undefined || changed.has(cell)) continue;
      const xmlCell = locateCell(xml, cell);
      const shared = changed.size > 0 && descendants(xmlCell,'f')[0]?.getAttribute('t') === 'shared';
      const canExpand = shared && item.formula && item.formulaType === 'normal';
      setValue(xmlCell, checked.current.get({ sheet: name, cell }), item.formula, !canExpand);
    }
    const dim = descendants(xml, 'dimension')[0];
    if (dim) dim.remove();
    serialize(path, xml);
  }
  const typePath = '[Content_Types].xml', types = parse(typePath);
  if (edits.length) {
    for (const [id, relationship] of rels) if (relationship.getAttribute('Type').endsWith('/calcChain')) {
      const path = targetPath(relationship.getAttribute('Target'));
      delete parts[path]; rels.delete(id); relationship.remove();
      descendants(types, 'Override').find((item) => item.getAttribute('PartName') === '/' + path)?.remove();
    }
    descendants(book, 'calcPr')[0]?.setAttribute('fullCalcOnLoad', '1');
  }
  // Reuse each source number format without copying its fills, borders or alignment.
  const stylePath = 'xl/styles.xml';
  const styles = reports.length && parts[stylePath] ? parse(stylePath) : null;
  const xfs = styles && descendants(styles, 'cellXfs')[0];
  const sourceStyles = new Map();
  const numericStyles = new Map();
  const reportStyle = (ref) => {
    if (!xfs || !ref) return {};
    if (!sourceStyles.has(ref.sheet)) {
      const sheet = sheets.find(item => item.getAttribute('name') === ref.sheet);
      const relationship = sheet && rels.get(sheet.getAttributeNS(office, 'id'));
      const source = relationship && parse(targetPath(relationship.getAttribute('Target')));
      sourceStyles.set(ref.sheet, new Map(source ? descendants(source, 'c')
        .map(cell => [cell.getAttribute('r'), Number(cell.getAttribute('s'))]) : []));
    }
    const index = sourceStyles.get(ref.sheet).get(ref.cell) ?? 0;
    const format = Number(xfs.children[index]?.getAttribute('numFmtId'));
    if (!format) return {};
    if (!numericStyles.has(format)) {
      numericStyles.set(format, xfs.children.length);
      element(xfs, main, 'xf', { numFmtId: format, fontId: 0, fillId: 0, borderId: 0, xfId: 0, applyNumberFormat: 1 });
    }
    return { s: numericStyles.get(format) };
  };
  let next = Math.max(0, ...sheets.map((sheet) => Number(sheet.getAttribute('sheetId')))) + 1;
  const names = new Set(sheets.map((item) => item.getAttribute('name').toLowerCase()));
  const sheetList = descendants(book, 'sheets')[0];
  for (const [name, rows] of reports) {
    let title = name;
    for (let suffix = 2; names.has(title.toLowerCase()); suffix++) title = name + ' ' + suffix;
    names.add(title.toLowerCase());
    while (parts['xl/worksheets/optimization-report-' + next + '.xml'] || rels.has('rIdOptimizationReport' + next)) next++;
    const target = 'worksheets/optimization-report-' + next + '.xml';
    const id = 'rIdOptimizationReport' + next;
    const sheet = element(sheetList, main, 'sheet', { name: title, sheetId: next++ });
    sheet.setAttributeNS(office, 'r:id', id);
    element(rel.documentElement, pkg, 'Relationship', { Id: id, Type: office + '/worksheet', Target: target });
    element(types.documentElement, ct, 'Override', { PartName: '/xl/' + target, ContentType: cellType });
    const xml = document.implementation.createDocument(main, 'worksheet');
    const data = element(xml.documentElement, main, 'sheetData');
    rows.forEach((values, row) => {
      const owner = element(data, main, 'row', { r: row + 1 });
      values.forEach((value, index) => {
        if (value === undefined) return;
        const formatted = value !== null && typeof value === 'object';
        const attributes = { r: columnName(index + 1) + (row + 1), ...(formatted ? reportStyle(value.ref) : {}) };
        setValue(element(owner, main, 'c', attributes), formatted ? value.value : value);
      });
    });
    serialize('xl/' + target, xml);
  }
  if (numericStyles.size) {
    xfs.setAttribute('count', xfs.children.length);
    serialize(stylePath, styles);
  }
  serialize(bookPath, book); serialize(relPath, rel); serialize(typePath, types);
  return zipSync(parts);
}

export function downloadWorkbook(bytes, edits, checked, reports, name) {
  const data = buildWorkbookExport(bytes, edits, checked, reports);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name.replace(/\.xlsx$/i, '') + (reports.length ? '.analysis' : '.edited') + '.xlsx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
