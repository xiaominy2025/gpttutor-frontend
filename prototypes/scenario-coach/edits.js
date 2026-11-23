import formulas from './formulas.json' with { type: 'json' };

export const constants = { B16: 700000, B18: 250, B22: 70, B23: 10000, B29: 150, B33: 720000, B35: 4000000 };
export const editableFormula = (cell) => Object.hasOwn(formulas, cell) && !['C45', 'C46', 'C47', 'C48'].includes(cell);
const inputs = ['B8', 'B9', 'B10', 'B11', 'C43', 'D43'];

function compile(formula) {
  const source = formula.trim().replace(/^=/, '').toUpperCase();
  const pattern = /\$?[A-D]\$?\d+|\d+(?:\.\d*)?(?:E[+-]?\d+)?|\.\d+(?:E[+-]?\d+)?|MIN|SUM|[()+*/,:-]|\s+/gy;
  const tokens = [];
  let offset = 0;
  for (const match of source.matchAll(pattern)) {
    offset += match[0].length;
    if (match[0].trim()) tokens.push(match[0]);
  }
  if (offset !== source.length || tokens.length > 80) throw Error('Unsupported formula syntax.');
  let index = 0;
  const cell = (token) => {
    const key = token?.replace(/\$/g, '');
    if (!Object.hasOwn(constants, key) && !Object.hasOwn(formulas, key) && !inputs.includes(key)) {
      throw Error('Unsupported reference ' + (key ?? '') + '. Use supported cells on the economic model sheet.');
    }
    return key;
  };
  function atom() {
    const token = tokens[index++];
    if (token === '+' || token === '-') {
      const next = atom();
      return (read) => (token === '-' ? -1 : 1) * next(read);
    }
    if (token === '(') {
      const next = expression();
      if (tokens[index++] !== ')') throw Error('Expected a closing parenthesis.');
      return next;
    }
    if (token === 'MIN' || token === 'SUM') {
      if (tokens[index++] !== '(') throw Error('Expected an opening parenthesis.');
      const terms = [];
      do {
        if (tokens[index + 1] === ':') {
          const start = cell(tokens[index]);
          const end = cell(tokens[index + 2]);
          index += 3;
          const first = Number(start.slice(1)), last = Number(end.slice(1));
          if (start[0] !== end[0] || first > last || last - first > 48) throw Error('Use a bounded single-column range.');
          for (let row = first; row <= last; row++) {
            const key = cell(start[0] + row);
            terms.push((read) => read(key));
          }
        } else terms.push(expression());
      } while (tokens[index] === ',' && ++index);
      if (tokens[index++] !== ')') throw Error('Expected a closing parenthesis.');
      return (read) => {
        const values = terms.map((term) => term(read));
        return token === 'MIN' ? Math.min(...values) : values.reduce((sum, value) => sum + value, 0);
      };
    }
    if (token && Number.isFinite(Number(token))) return () => Number(token);
    const key = cell(token);
    if (key === 'C45' || key === 'C48') throw Error('Reference a numeric model input or supported output.');
    return (read) => read(key);
  }
  function chain(next, operators) {
    let left = next();
    while (operators.includes(tokens[index])) {
      const op = tokens[index++];
      const right = next();
      const previous = left;
      left = (read) => {
        const a = previous(read), b = right(read);
        switch (op) {
          case '+': return a + b;
          case '-': return a - b;
          case '*': return a * b;
          default: return a / b;
        }
      };
    }
    return left;
  }
  function expression() { return chain(() => chain(atom, ['*', '/']), ['+', '-']); }
  const evaluate = expression();
  if (index !== tokens.length) throw Error('Unexpected formula token.');
  return evaluate;
}

const original = Object.fromEntries(Object.entries(formulas)
  .filter(([key]) => key !== 'C45' && key !== 'C48').map(([key, formula]) => [key, compile(formula)]));
const prepared = new WeakMap();

export function prepareEdits(edits) {
  if (!edits || typeof edits !== 'object' || Array.isArray(edits)) throw Error('Invalid model edits.');
  if (prepared.has(edits)) return prepared.get(edits);
  const fixed = { ...constants };
  const compiled = { ...original };
  for (const [key, value] of Object.entries(edits)) {
    if (Object.hasOwn(constants, key) && Number.isFinite(value) && value >= 0 && value <= 1e12
      && (key !== 'B22' || Number.isInteger(value))) fixed[key] = value;
    else if (editableFormula(key) && typeof value === 'string' && value.length <= 160) compiled[key] = compile(value);
    else throw Error('Unsupported edit to ' + key + '.');
  }
  const evaluate = (scenario, decisions) => {
    const values = { ...fixed, ...Object.fromEntries(inputs.slice(0, 4).map((key) => [key, scenario[key]])), ...decisions };
    const active = new Set();
    const read = (key) => {
      if (Object.hasOwn(values, key)) return values[key];
      if (active.has(key)) throw Error('Circular formula reference at ' + key + '.');
      if (!Object.hasOwn(compiled, key)) throw Error('Unsupported numeric reference ' + key + '.');
      active.add(key);
      const value = compiled[key](read);
      if (!Number.isFinite(value)) throw Error('Invalid calculation at ' + key + '. Check for division by zero or overflow.');
      active.delete(key);
      return values[key] = value;
    };
    for (const cell of Object.keys(compiled)) read(cell);
    values.C45 = values.C43 + ' additional machines';
    values.C48 = values.C46 === 0 ? null : values.C47 / values.C46;
    return values;
  };
  prepared.set(edits, evaluate);
  return evaluate;
}
