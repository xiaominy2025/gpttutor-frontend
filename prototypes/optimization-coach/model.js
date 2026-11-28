import { compile, reference, shape, span } from './formula.js';

const key = ({ sheet, cell }) => JSON.stringify([sheet.toLowerCase(), cell]);
const label = ({ sheet, cell }) => sheet + '!' + cell;
const constant = value => ({ value, terms: new Map() });

function affine(value) {
  if (value === undefined) return constant(0);
  if (typeof value === 'number' && Number.isFinite(value)) return constant(value);
  if (value?.terms instanceof Map) return value;
  throw Error('Expected a numeric formula or cell.');
}

function scale(form, factor) {
  return {
    value: form.value * factor,
    terms: new Map([...form.terms].map(([id, coefficient]) => [id, coefficient * factor])
      .filter(([, coefficient]) => coefficient !== 0)),
  };
}

function binary(op, first, second) {
  if (Array.isArray(first) || Array.isArray(second)) {
    if (Array.isArray(first) && Array.isArray(second) && (first.length !== second.length || first.width !== second.width)) {
      throw Error('Formula ranges must have matching dimensions.');
    }
    if (Array.isArray(first)) return Object.assign(
      first.map((item, i) => binary(op, item, Array.isArray(second) ? second[i] : second)), { width: first.width });
    return Object.assign(second.map(item => binary(op, first, item)), { width: second.width });
  }
  const a = affine(first);
  const b = affine(second);
  if (op === '*') {
    if (a.terms.size && b.terms.size) throw Error('Nonlinear multiplication of decision-dependent expressions.');
    return a.terms.size ? scale(a, b.value) : scale(b, a.value);
  }
  if (op === '/') {
    if (b.terms.size || b.value === 0) throw Error('Division requires a nonzero denominator independent of decisions.');
    return scale(a, 1 / b.value);
  }
  if (op !== '+' && op !== '-') throw Error('Unsupported numeric operator ' + op + '.');
  const sign = op === '+' ? 1 : -1;
  const terms = new Map(a.terms);
  for (const [id, coefficient] of b.terms) {
    const total = (terms.get(id) ?? 0) + sign * coefficient;
    if (total === 0) terms.delete(id);
    else terms.set(id, total);
  }
  return { value: a.value + sign * b.value, terms };
}

function aggregate(fn, args) {
  if (fn === 'SUMPRODUCT') {
    if (args.some(arg => !Array.isArray(arg) || arg.length !== args[0].length || arg.width !== args[0].width)) {
      throw Error('SUMPRODUCT requires matching ranges.');
    }
    const products = args.reduce((left, right) => binary('*', left, right));
    return aggregate('SUM', [products]);
  }
  const values = args.flat().filter(value => value !== undefined).map(affine);
  if (fn === 'MIN' || fn === 'MAX') {
    if (values.some(value => value.terms.size)) throw Error(fn + ' is nonlinear when it depends on a decision.');
    return constant(values.length ? Math[fn.toLowerCase()](...values.map(item => item.value)) : 0);
  }
  const sum = values.reduce((a, b) => binary('+', a, b), constant(0));
  return fn === 'AVERAGE' ? scale(sum, 1 / values.length) : sum;
}

function at(key, index, field, operation) {
  try { return operation(); }
  catch (error) {
    error.configuration ??= { key, index, field };
    throw error;
  }
}

function evaluator(tabs, variableIds = new Map()) {
  const cache = new Map();
  const active = new Set();
  function read(ref) {
    const id = key(ref);
    if (variableIds.has(id)) return { value: 0, terms: new Map([[variableIds.get(id), 1]]) };
    if (cache.has(id)) return cache.get(id);
    if (active.has(id)) throw Error('Circular dependency at ' + label(ref) + '.');
    if (active.size >= 256) throw Error('Formula dependency depth exceeds the supported limit.');
    const tab = tabs.get(ref.sheet.toLowerCase());
    if (!tab) throw Error('Unknown worksheet ' + ref.sheet + '.');
    const item = tab.cells[ref.cell];
    if (item?.formula === undefined && !item?.error) return item?.value === '' ? undefined : item?.value;
    active.add(id);
    try {
      if (item.formula === undefined || (item.formulaType && item.formulaType !== 'normal')) {
        throw Error('Unsupported Excel formula type or stored error.');
      }
      const named = token => {
        const declaration = tab.names?.find(({ name }) => name.toUpperCase() === token?.toUpperCase());
        return declaration && reference(declaration.target.replace(/^=/, ''), tab.name);
      };
      const value = compile(item.formula, tab.name, named, { binary, aggregate })(read);
      cache.set(id, value);
      return value;
    } catch (error) {
      throw Error(label(ref) + ': ' + error.message);
    } finally {
      active.delete(id);
    }
  }

  function numeric(ref) {
    try {
      const result = read(ref);
      if (result === undefined) throw Error('The mapped cell is empty.');
      const form = affine(result);
      if (![form.value, ...form.terms.values()].every(Number.isFinite)) throw Error('Non-finite formula result.');
      return form;
    } catch (error) {
      throw Error(label(ref) + ': ' + error.message);
    }
  }

  return numeric;
}

export function recalculate(sheets) {
  const numeric = evaluator(new Map(sheets.map(sheet => [sheet.name.toLowerCase(), sheet])));
  return sheets.map(sheet => ({ ...sheet, cells: Object.fromEntries(Object.entries(sheet.cells).map(([cell, item]) => {
    if (item.formula === undefined) return [cell, item];
    try { return [cell, { ...item, value: numeric({ sheet: sheet.name, cell }).value }]; }
    catch (error) { return [cell, { ...item, value: '—', recalculationError: error.message }]; }
  })) }));
}

export function compileModel(sheets, config) {
  const tabs = new Map(sheets.map(sheet => [sheet.name.toLowerCase(), sheet]));
  if (!['maximize', 'minimize'].includes(config.direction)) throw Error('Choose Maximize or Minimize.');
  const incompatible = [...new Set(sheets.flatMap(sheet => sheet.incompatible ?? []))];
  if (incompatible.length) throw Error(incompatible.join(' '));
  const variableIds = new Map();
  const numeric = evaluator(tabs, variableIds);

  function locations({ sheet, range }) {
    const tab = tabs.get(sheet.toLowerCase());
    if (!tab) throw Error('Unknown worksheet ' + sheet + '.');
    const parts = range.trim().split(':');
    const refs = parts.map(part => reference(part.trim(), tab.name));
    if (refs.length > 2 || refs.some(ref => !ref || ref.sheet !== tab.name)) throw Error('Invalid cell or range ' + range + '.');
    return refs.length === 1 ? refs : span(...refs);
  }

  const groups = config.variables.map(({ type = 'continuous', lower = 0, upper = Infinity, ...selection }, index) => at('variables', index, 'ref', () => {
    if (!['continuous', 'integer', 'binary'].includes(type)) throw Error('Unsupported variable type.');
    const ranges = (selection.refs ?? [selection]).map(locations);
    const items = ranges.flat().map(ref => {
      const item = tabs.get(ref.sheet.toLowerCase()).cells[ref.cell];
      if (variableIds.has(key(ref)) || item?.formula !== undefined || item?.error || !Number.isFinite(item?.value)) {
        throw Error('Select a distinct numeric input at ' + label(ref) + '.');
      }
      variableIds.set(key(ref), variableIds.size);
      return { ...ref, type, original: item.value };
    });
    return { type, lower, upper, ranges, items };
  }));
  const variables = groups.flatMap(({ type, lower, upper, ranges, items }, index) => {
    function expand(bound, field) {
      return at('variables', index, field, () => {
        if (typeof bound === 'number') return items.map(() => ({ value: bound }));
        const mapped = (Array.isArray(bound) ? bound : [bound]).map(locations);
        const refs = mapped.flat();
        if (refs.length !== 1 && (refs.length !== items.length || !mapped.every(range => range.length === 1) && !ranges.every(range => range.length === 1) &&
            (mapped.length !== ranges.length || mapped.some((range, i) => range.length !== ranges[i].length || shape(range) !== shape(ranges[i]))))) {
          throw Error('Bound cells must match the decision group in count, range shape and order.');
        }
        return items.map((_, i) => {
          const source = refs[refs.length === 1 ? 0 : i];
          const form = numeric(source);
          if (form.terms.size) throw Error(label(source) + ' depends on a decision. Use an explicit constraint for that relationship.');
          return { value: form.value, source };
        });
      });
    }
    const minimum = expand(lower, 'lower');
    const maximum = expand(upper, 'upper');
    return items.map((item, i) => {
      const min = type === 'binary' ? Math.max(0, minimum[i].value) : minimum[i].value;
      const max = type === 'binary' ? Math.min(1, maximum[i].value) : maximum[i].value;
      if (min > max || Number.isNaN(min) || Number.isNaN(max) || min === Infinity || max === -Infinity ||
          (type !== 'continuous' && Math.ceil(min) > Math.floor(max))) {
        at('variables', index, 'lower', () => { throw Error('Conflicting variable bounds at ' + label(item) + '.'); });
      }
      return { ...item, lower: min, upper: max, lowerSource: minimum[i].source, upperSource: maximum[i].source };
    });
  });
  if (!variables.length || variables.length > 500) throw Error('Select between 1 and 500 decision cells.');

  const objectiveCells = at('objective', 0, 'ref', () => locations(config.objective));
  if (objectiveCells.length !== 1) throw Error('Select one objective cell.');
  const constraints = config.constraints.flatMap(({ name, left, relation, right }, index) => at('constraints', index, 'left', () => {
    if (!['<=', '>=', '='].includes(relation)) throw Error('Use ≤, ≥ or = for a constraint.');
    const lhs = locations(left);
    const fixed = Number.isFinite(right);
    if (!fixed && (!right || typeof right !== 'object')) at('constraints', index, 'right', () => { throw Error('Enter a finite limit or choose a worksheet cell or range.'); });
    const rhs = fixed ? [] : at('constraints', index, 'right', () => locations(right));
    if (!fixed && rhs.length !== 1 && (lhs.length !== rhs.length || shape(lhs) !== shape(rhs))) {
      at('constraints', index, 'right', () => { throw Error('Constraint ranges must match: ' + name + '.'); });
    }
    return lhs.map((ref, i) => {
      const leftForm = numeric(ref);
      const rightRef = fixed ? right : rhs[rhs.length === 1 ? 0 : i];
      const rightForm = fixed ? constant(right) : at('constraints', index, 'right', () => numeric(rightRef));
      return { name, relation, left: ref, right: rightRef, leftForm, rightForm, form: binary('-', leftForm, rightForm) };
    });
  }));
  if (constraints.length > 2000) throw Error('Too many expanded constraints.');
  return { direction: config.direction, objective: at('objective', 0, 'ref', () => numeric(objectiveCells[0])), variables, constraints };
}
