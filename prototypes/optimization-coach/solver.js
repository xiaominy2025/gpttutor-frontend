import loadHighs from 'highs';

function valueAt(form, point) {
  return [...form.terms].reduce((result, [index, coefficient]) => result + coefficient * point[index], form.value);
}

function expression(form, size) {
  return Array.from({ length: size }, (_, index) => {
    const coefficient = form.terms.get(index) ?? 0;
    return (coefficient < 0 ? ' - ' : ' + ') + Math.abs(coefficient) + ' x' + index;
  }).join('');
}

export function toLp(model) {
  const { variables, constraints, objective, direction } = model;
  const rows = constraints.map(({ form, relation }, index) =>
    ' c' + index + ':' + expression(form, variables.length) + ' ' + relation + ' ' + (-form.value));
  const bound = number => Number.isFinite(number) ? String(number) : number < 0 ? '-inf' : '+inf';
  const bounds = variables.map(({ lower, upper }, index) => ' ' + bound(lower) + ' <= x' + index + ' <= ' + bound(upper));
  const discrete = variables.flatMap(({ type }, index) => type === 'continuous' ? [] : ['x' + index]);
  return [
    direction === 'maximize' ? 'Maximize' : 'Minimize',
    ' obj:' + expression(objective, variables.length),
    'Subject To', ...rows, 'Bounds', ...bounds,
    ...(discrete.length ? ['Generals', ' ' + discrete.join(' ')] : []),
    'End', '',
  ].join('\n');
}

export async function solveModel(model, runtimeOptions, preparedSolver) {
  for (const form of [model.objective, ...model.constraints.map(item => item.form)]) {
    if (!Number.isFinite(form.value) || Math.abs(form.value) >= 1e20 ||
        [...form.terms.values()].some(value => Math.abs(value) <= 1e-9 || Math.abs(value) >= 1e15)) {
      throw Error('Model coefficients exceed supported numerical limits. Rescale the affected formulas.');
    }
  }
  const highs = preparedSolver ?? await loadHighs(runtimeOptions);
  const result = highs.solve(toLp(model), {
    output_flag: false, time_limit: 5, mip_rel_gap: 0, mip_abs_gap: 0,
  });
  const original = model.variables.map(item => item.original);
  const baseline = { objective: valueAt(model.objective, original), variables: original };
  const statuses = { Infeasible: 'infeasible', Unbounded: 'unbounded' };
  if (result.Status !== 'Optimal') {
    return { status: statuses[result.Status] ?? 'uncertain', solverStatus: result.Status, baseline };
  }
  const solution = model.variables.map((_, index) => result.Columns['x' + index]?.Primal);
  const tolerance = 1e-6;
  const valid = model.variables.every(({ lower, upper, type }, index) => {
    const value = solution[index];
    return Number.isFinite(value) && value >= lower - tolerance && value <= upper + tolerance &&
      (type === 'continuous' || Math.abs(value - Math.round(value)) <= tolerance);
  });
  const constraints = model.constraints.map(({ form, name, relation, left, right }) => {
    const residual = valueAt(form, solution);
    const slack = relation === '<=' ? -residual : relation === '>=' ? residual : -Math.abs(residual);
    return { name, left, right, relation, originalResidual: valueAt(form, original), residual, slack,
      status: !Number.isFinite(slack) || slack < -tolerance ? 'violated' : slack <= tolerance ? 'binding' : 'nonbinding' };
  });
  const objective = valueAt(model.objective, solution);
  if (!valid || !Number.isFinite(objective) || constraints.some(item => item.status === 'violated')) {
    return { status: 'uncertain', solverStatus: result.Status, baseline };
  }
  return { status: 'optimal', baseline, optimized: { objective, variables: solution }, constraints };
}
