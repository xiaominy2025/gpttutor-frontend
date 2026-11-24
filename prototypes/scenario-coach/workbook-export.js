import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';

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

function setValue(cell, value, formula) {
  for (const node of [...cell.children]) if (['f', 'v', 'is'].includes(node.localName)) node.remove();
  cell.removeAttribute('t');
  if (formula !== undefined) element(cell, main, 'f', {}, formula.replace(/^=/, ''));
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

function reportSheets(analysis, reference, managementActions) {
  if (!analysis) return [];
  const decisions = analysis.alternatives.map(({ title }) => title);
  const indicators = analysis.variables.filter(({ indicator }) => indicator);
  const scenarioRows = [['Scenario', ...(analysis.proposed ? [] : ['Decision']), ...analysis.measures.map(({ title }) => title),
    ...indicators.map(({ title }) => title), ...(analysis.proposed ? [] : ['Preference'])]];
  for (const { scenario, entries, preferred } of analysis.rows) entries.forEach(({ values, indicators: result }, i) =>
    scenarioRows.push([scenario.title, ...(analysis.proposed ? [] : [decisions[i]]), ...values, ...indicators.map(({ key }) => result[key]),
      ...(analysis.proposed ? [] : [preferred.includes(i) ? preferred.length > 1 ? 'Tie' : 'Preferred' : ''])]));
  const curveRows = (compare) => [
    ['Reference scenario', analysis.scenarios[reference].title],
    ['Variable', 'Trial value', ...decisions, ...(compare && decisions.length === 2 ? ['Decision 2 minus Decision 1'] : [])],
    ...analysis.curves(reference, compare).flatMap(({ variable, points }) => points.map(({ x, values }) =>
      [variable.title, x, ...values, ...(compare && decisions.length === 2 ? [values[1] - values[0]] : [])])),
  ];
  return [['Scenario Results', scenarioRows], ['Sensitivity Analysis', curveRows(false)],
    ...(analysis.proposed ? [] : [['Decision Comparison', curveRows(true)]]),
    ...(managementActions?.trim() ? [['Management Actions', [['Your Management Actions'], [managementActions]]]] : [])];
}

export function buildWorkbookExport(bytes, edits, checked, analysis = null, reference = 0, managementActions) {
  if (!edits.length && !analysis) return bytes;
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
    for (const { cell } of edits.filter((entry) => entry.sheet === name)) {
      const item = model.cells[cell];
      setValue(locateCell(xml, cell), checked.current.get({ sheet: name, cell }), item.formula);
    }
    for (const [cell, item] of Object.entries(model.cells)) {
      if (item.formula === undefined) continue;
      setValue(locateCell(xml, cell), checked.current.get({ sheet: name, cell }), item.formula);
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
  let next = Math.max(0, ...sheets.map((sheet) => Number(sheet.getAttribute('sheetId')))) + 1;
  const names = new Set(sheets.map((item) => item.getAttribute('name').toLowerCase()));
  const sheetList = descendants(book, 'sheets')[0];
  for (const [name, rows] of reportSheets(analysis, reference, managementActions)) {
    let title = name;
    for (let suffix = 2; names.has(title.toLowerCase()); suffix++) title = name + ' ' + suffix;
    names.add(title.toLowerCase());
    const target = 'worksheets/scenario-report-' + next + '.xml';
    const id = 'rIdScenarioReport' + next;
    if (parts['xl/' + target] || rels.has(id)) throw Error('Workbook report names conflict with an existing package part.');
    const sheet = element(sheetList, main, 'sheet', { name: title, sheetId: next++ });
    sheet.setAttributeNS(office, 'r:id', id);
    element(rel.documentElement, pkg, 'Relationship', { Id: id, Type: office + '/worksheet', Target: target });
    element(types.documentElement, ct, 'Override', { PartName: '/xl/' + target, ContentType: cellType });
    const xml = document.implementation.createDocument(main, 'worksheet');
    const data = element(xml.documentElement, main, 'sheetData');
    rows.forEach((values, row) => {
      const owner = element(data, main, 'row', { r: row + 1 });
      values.forEach((value, index) => {
        const col = index < 26 ? String.fromCharCode(65 + index) : 'A' + String.fromCharCode(65 + index - 26);
        setValue(element(owner, main, 'c', { r: col + (row + 1) }), value);
      });
    });
    serialize('xl/' + target, xml);
  }
  serialize(bookPath, book); serialize(relPath, rel); serialize(typePath, types);
  return zipSync(parts);
}

export function downloadWorkbook(bytes, edits, checked, analysis, reference, name, managementActions) {
  const data = buildWorkbookExport(bytes, edits, checked, analysis, reference, managementActions);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name.replace(/\.xlsx$/i, '') + (analysis ? '.analysis' : '.edited') + '.xlsx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
