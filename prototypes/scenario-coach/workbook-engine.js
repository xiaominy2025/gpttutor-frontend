const address = '[A-Z]{1,3}[1-9]\\d{0,6}';
const qualified = "(?:(?:'(?:[^']|'')+'|[A-Z_][A-Z0-9_.]*)!)?\\$?[A-Z]{1,3}\\$?[1-9]\\d{0,6}";
const grammar = new RegExp(
  '(?:' + qualified + ')(?![A-Z0-9_.(])|"(?:""|[^"])*"|(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:E[+-]?\\d+)?|[A-Z_][A-Z0-9_.]*|[+*/&(),:-]|\\s+',
  'igy',
);
const inputAddress = new RegExp('^' + address + '$');

function reference(token, fallback) {
  const i = token.lastIndexOf('!');
  const sheet = i < 0 ? fallback : token.slice(0, i).replace(/^'|'$/g, '').replaceAll("''", "'");
  const cell = token.slice(i + 1).replaceAll('$', '').toUpperCase();
  return inputAddress.test(cell) ? { sheet, cell } : null;
}

class DivisionByZero extends Error {}
const numeric = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value === undefined) return 0;
  throw Error('Arithmetic requires a numeric cell.');
};

function span(start, end) {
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

function compile(source, sheet, named) {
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
      return (read) => (token === '-' ? -1 : 1) * numeric(unary(read));
    }
    if (token === '(') {
      const inner = expression();
      expect(')');
      return inner;
    }
    if (token && /^[A-Z_]/i.test(token) && peek() === '(') {
      const fn = token.toUpperCase();
      if (fn !== 'MIN' && fn !== 'SUM') throw Error('Unsupported function ' + fn + '.');
      expect('(');
      const args = [];
      do {
        if (tokens[index + 1] === ':') {
          const start = point(tokens[index]);
          const end = start && point(tokens[index + 2], start.sheet);
          if (!start || !end) throw Error('Unsupported range reference.');
          index += 3;
          args.push((read) => span(start, end).map(read));
        } else {
          const input = tokens[index];
          const simpleReference = point(input) && [',', ')'].includes(tokens[index + 1]);
          const evaluate = expression();
          args.push((read) => {
            const value = evaluate(read);
            if (typeof value === 'string' && !simpleReference) throw Error('Text arguments to ' + fn + ' are unsupported.');
            return [value];
          });
        }
        if (peek() !== ',') break;
        index++;
      } while (true);
      expect(')');
      return (read) => {
      const values = args.flatMap((arg) => arg(read)).filter((value) => typeof value === 'number');
        return fn === 'SUM' ? values.reduce((sum, value) => sum + value, 0) : values.length ? Math.min(...values) : 0;
      };
    }
    if (token?.startsWith('"')) return () => token.slice(1, -1).replaceAll('""', '"');
    if (token && Number.isFinite(Number(token))) return () => Number(token);
    const target = point(token);
    if (!target) throw Error('Unsupported formula reference ' + (token ?? '') + '.');
    return (read) => read(target);
  }
  function chain(next, operators) {
    let left = next();
    while (operators.includes(peek())) {
      const op = tokens[index++];
      const right = next(), before = left;
      left = (read) => {
        const a = before(read), b = right(read);
        if (op === '&') return String(a ?? '') + String(b ?? '');
        const x = numeric(a), y = numeric(b);
        switch (op) {
          case '+': return x + y;
          case '-': return x - y;
          case '*': return x * y;
          default:
            if (y === 0) throw new DivisionByZero();
            return x / y;
        }
      };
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

const id = ({ sheet, cell }) => sheet.toLowerCase() + '!' + cell;

export function createWorkbookEngine(sheets) {
  const sheetNames = new Set(sheets.map(({ name }) => name.toLowerCase()));
  const entries = new Map();
  const formulaKeys = [];
  for (const sheet of sheets) {
    if (sheet.incompatible?.length) throw Error(sheet.incompatible.join(' '));
    const names = new Map();
    const declarations = [...(sheet.names ?? [])].sort((a, b) => Number(a.scope !== null) - Number(b.scope !== null));
    for (const { name, target, scope } of declarations) {
      const literal = target.trim().replace(/^=/, '');
      const bind = (scope !== null || literal.includes('!')) && reference(literal, sheet.name);
      if (bind) names.set(name.toUpperCase(), bind);
    }
    for (const [cell, item] of Object.entries(sheet.cells)) {
      const location = { sheet: sheet.name, cell };
      const key = id(location);
      let evaluator;
      if (item.formula !== undefined) {
        try {
          if (item.formulaType && item.formulaType !== 'normal') throw Error('Unsupported ' + item.formulaType + ' formula.');
          evaluator = compile(item.formula, sheet.name, (token) => names.get(token?.toUpperCase()));
        } catch (failure) { throw Error(sheet.name + '!' + cell + ': ' + failure.message); }
        formulaKeys.push(location);
      }
      if (item.error && !evaluator) throw Error(sheet.name + '!' + cell + ': unsupported stored Excel error.');
      entries.set(key, { evaluator, value: item.value === '' ? undefined : item.value });
    }
  }
  return {
    formulaKeys,
    run(overrides = []) {
      const changes = new Map();
      for (const { sheet, cell, value } of overrides) {
        const key = id({ sheet, cell });
        if (changes.has(key) || !Number.isFinite(value) || !entries.has(key) || entries.get(key).evaluator ||
          typeof entries.get(key).value !== 'number') throw Error('Choose a distinct numeric model input: ' + sheet + '!' + cell);
        changes.set(key, value);
      }
      const cache = new Map();
      const active = new Set();
      function read(location) {
        if (!sheetNames.has(location.sheet.toLowerCase())) throw Error('Unknown worksheet ' + location.sheet + '.');
        const key = id(location);
        if (changes.has(key)) return changes.get(key);
        if (active.has(key)) throw Error('Circular reference at ' + location.sheet + '!' + location.cell + '.');
        if (cache.has(key)) {
          const value = cache.get(key);
          if (value instanceof DivisionByZero) throw value;
          return value;
        }
        const item = entries.get(key);
        if (!item?.evaluator) return item?.value;
        if (active.size >= 256) throw Error('Formula dependency depth exceeds the supported limit.');
        active.add(key);
        try {
          const value = item.evaluator(read) ?? 0;
          if (typeof value === 'number' && !Number.isFinite(value)) throw Error('Non-finite result.');
          cache.set(key, value);
          return value;
        } catch (failure) {
          if (failure instanceof DivisionByZero) { cache.set(key, failure); throw failure; }
          throw Error(location.sheet + '!' + location.cell + ': ' + failure.message);
        } finally { active.delete(key); }
      }
      const get = (location) => {
        try { return read(location); }
        catch (error) { if (error instanceof DivisionByZero) return null; throw error; }
      };
      for (const location of formulaKeys) get(location);
      return { get };
    },
  };
}

export function validateWorkbookCache(sheets, engine = createWorkbookEngine(sheets)) {
  const baseline = engine.run();
  for (const ref of engine.formulaKeys) {
    const item = sheets.find(({ name }) => name === ref.sheet).cells[ref.cell];
    const expected = item.error && item.value === '#DIV/0!' ? null : item.value;
    const actual = baseline.get(ref);
    const matches = typeof expected === 'number' && typeof actual === 'number'
      ? Math.abs(expected - actual) <= Math.max(1e-8, Math.max(Math.abs(expected), Math.abs(actual)) * 1e-12)
      : expected === actual;
    if (!matches) throw Error('Excel cached value does not match recalculation at ' + ref.sheet + '!' + ref.cell +
      '. Recalculate and save the source workbook in desktop Excel first.');
  }
  if (!engine.formulaKeys.length) throw Error('No workbook formulas were found to validate.');
  return baseline;
}
