import { unzipSync, strFromU8 } from 'fflate';

export function readWorkbook(bytes) {
  const parts = unzipSync(bytes);
  const parse = (name) => new DOMParser().parseFromString(strFromU8(parts[name]), 'application/xml');
  const nodes = (node, tag) => [...node.getElementsByTagNameNS('*', tag)];
  const texts = (node) => nodes(node, 't').map((item) => item.textContent).join('');
  const strings = parts['xl/sharedStrings.xml'] ? nodes(parse('xl/sharedStrings.xml'), 'si').map(texts) : [];
  const relationships = Object.fromEntries(nodes(parse('xl/_rels/workbook.xml.rels'), 'Relationship')
    .map((item) => [item.getAttribute('Id'), item.getAttribute('Target')]));
  return nodes(parse('xl/workbook.xml'), 'sheet').map((sheet) => {
    const target = relationships[sheet.getAttribute('r:id')];
    const xml = parse(target.startsWith('/') ? target.slice(1) : 'xl/' + target);
    const cells = Object.fromEntries(nodes(xml, 'c').map((item) => {
      const raw = nodes(item, 'v')[0]?.textContent;
      const type = item.getAttribute('t');
      const value = type === 's' ? strings[Number(raw)] : type === 'inlineStr' ? texts(item)
        : raw === undefined ? '' : type && type !== 'n' ? raw : Number(raw);
      return [item.getAttribute('r'), { value, formula: nodes(item, 'f')[0]?.textContent }];
    }));
    const rowCount = Math.max(1, ...Object.keys(cells).map((key) => Number(key.match(/\d+$/)[0])));
    const colCount = Math.max(1, ...Object.keys(cells).map((key) => [...key.match(/^[A-Z]+/)[0]]
      .reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0)));
    return { name: sheet.getAttribute('name'), cells, rowCount, colCount };
  });
}

export function columnName(index) {
  return index <= 26 ? String.fromCharCode(64 + index)
    : columnName(Math.floor((index - 1) / 26)) + columnName((index - 1) % 26 + 1);
}
