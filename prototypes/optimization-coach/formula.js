const address = '[A-Z]{1,3}[1-9]\\d{0,6}';
const qualified = "(?:(?:'(?:[^']|'')+'|[A-Z_][A-Z0-9_.]*)!)?\\$?[A-Z]{1,3}\\$?[1-9]\\d{0,6}";
const grammar = new RegExp(
  '(?:' + qualified + ')(?![A-Z0-9_.(])|"(?:""|[^"])*"|(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:E[+-]?\\d+)?|[A-Z_][A-Z0-9_.]*|[+*/&(),:-]|\\s+',
  'igy',
);
const inputAddress = new RegExp('^' + address + '$');

export function reference(token, fallback) {
  const i = token.lastIndexOf('!');
  const sheet = i < 0 ? fallback : token.slice(0, i).replace(/^'|'$/g, '').replaceAll("''", "'");
  const cell = token.slice(i + 1).replaceAll('$', '').toUpperCase();
  return inputAddress.test(cell) ? { sheet, cell } : null;
}

export function span(start, end) {
  const split = ({ cell }) => {
    const [, column, row] = cell.match(/^([A-Z]+)(\d+)$/);
    return [[...column].reduce((i, ch) => i * 26 + ch.charCodeAt(0) - 64, 0), Number(row)];
  };
  const [left, top] = split(start), [right, bottom] = split(end);
  if (start.sheet.toLowerCase() !== end.sheet.toLowerCase() || right < left || bottom < top ||
    (right - left + 1) * (bottom - top + 1) > 500) throw Error('Unsupported range.');
  const columnName = (col) => col <= 26 ? String.fromCharCode(64 + col)
    : columnName(Math.floor((col - 1) / 26)) + columnName((col - 1) % 26 + 1);
  const list = [];
  for (let row = top; row <= bottom; row++) for (let col = left; col <= right; col++) {
    list.push({ sheet: start.sheet, cell: columnName(col) + row });
  }
  return list;
}

export function shape(refs) {
  const firstRow = refs[0].cell.match(/\d+$/)[0];
  return refs.filter(ref => ref.cell.match(/\d+$/)[0] === firstRow).length;
}

export function compile(source, sheet, named, math) {
  const formula = source.trim().replace(/^=/, '');
  const tokens = [];
  let offset = 0;
  for (const match of formula.matchAll(grammar)) {
    offset += match[0].length;
    if (match[0].trim()) tokens.push(match[0]);
  }
  if (offset !== formula.length || !tokens.length || tokens.length > 160) throw Error('Unsupported formula syntax.');
  let index = 0;
  const peek = () => tokens[index];
  const expect = (token) => {
    if (tokens[index++] !== token) throw Error('Expected ' + token + '.');
  };
  const point = (token, tab = sheet) => named(token) ?? (token && reference(token, tab));
  function atom() {
    const token = tokens[index++];
    if (token === '+' || token === '-') {
      const unary = atom();
      return (read) => math.binary('*', token === '-' ? -1 : 1, unary(read));
    }
    if (token === '(') {
      const inner = expression();
      expect(')');
      return inner;
    }
    if (token && /^[A-Z_]/i.test(token) && peek() === '(') {
      const fn = token.toUpperCase();
      if (!['MIN', 'MAX', 'SUM', 'AVERAGE', 'SUMPRODUCT'].includes(fn)) throw Error('Unsupported function ' + fn + '.');
      expect('(');
      const args = [];
      do {
        args.push(expression());
        if (peek() !== ',') break;
        index++;
      } while (true);
      expect(')');
      return (read) => math.aggregate(fn, args.map((arg) => arg(read)));
    }
    if (token?.startsWith('"')) return () => token.slice(1, -1).replaceAll('""', '"');
    if (token && Number.isFinite(Number(token))) return () => Number(token);
    const target = point(token);
    if (!target) throw Error('Unsupported formula reference ' + (token ?? '') + '.');
    if (peek() === ':') {
      index++;
      const end = point(tokens[index++], target.sheet);
      if (!end) throw Error('Unsupported range reference.');
      const locations = span(target, end);
      return (read) => Object.assign(locations.map(read), { width: shape(locations) });
    }
    return (read) => read(target);
  }
  function chain(next, operators) {
    let left = next();
    while (operators.includes(peek())) {
      const op = tokens[index++];
      const right = next(), before = left;
      left = (read) => math.binary(op, before(read), right(read));
    }
    return left;
  }
  function expression() {
    return chain(() => chain(() => chain(atom, ['*', '/']), ['+', '-']), ['&']);
  }
  const calculate = expression();
  if (index !== tokens.length) throw Error('Unexpected formula token.');
  return calculate;
}


export function translateShared(source, anchor, target) {
  const shifts = [anchor, target].map(cell => {
    const [, letters, row] = cell.match(/^([A-Z]+)(\d+)$/);
    return [[...letters].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0), Number(row)];
  });
  const [[left, top], [right, bottom]] = shifts;
  return source.replace(grammar, token => {
    const match = token.match(/^(.*!)?(\$?)([A-Z]{1,3})(\$?)([1-9]\d{0,6})$/i);
    if (!match) return token;
    const [, prefix = '', fixedCol, letters, fixedRow, row] = match;
    let col = [...letters.toUpperCase()].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0);
    col += fixedCol ? 0 : right - left;
    const line = Number(row) + (fixedRow ? 0 : bottom - top);
    if (col < 1 || col > 16384 || line < 1 || line > 1048576) throw Error('Shared reference is outside the worksheet.');
    let name = '';
    while (col > 0) {
      col--;
      name = String.fromCharCode(65 + col % 26) + name;
      col = Math.floor(col / 26);
    }
    return prefix + fixedCol + name + fixedRow + line;
  });
}
