const tolerance = 1e-6;
export const evaluate = (form, values) =>
  [...form.terms].reduce((value, [index, scale]) => value + scale * values[index], form.value);
export const improvement = (model, start, end) => (model.direction === 'minimize' ? -1 : 1) * (end - start);
const slackFor = (relation, lhs, rhs) =>
  relation === '<=' ? rhs - lhs : relation === '>=' ? lhs - rhs : -Math.abs(lhs - rhs);
export const address = (ref, primary) => ref.sheet === primary ? ref.cell : ref.sheet + '!' + ref.cell;
export const rowName = (row, primary) => row.name ? row.name + ' · ' + address(row.ref, primary) : address(row.ref, primary);

export function analyze(model, result) {
  const baseline = result.baseline.variables;
  const solution = result.optimized?.variables;
  let feasible = true;
  const rows = [];
  function measure(row, original, value, limit) {
    if (original < -tolerance) feasible = false;
    if (!solution) return;
    const slack = slackFor(row.relation, value, limit);
    rows.push({ ...row, value, limit, slack, binding: slack <= tolerance,
      utilization: row.relation === '<=' && limit > 0 && value >= 0 ? value / limit : null });
  }
  model.constraints.forEach((constraint, index) => {
    const { leftForm, rightForm, relation } = constraint;
    measure({ ...constraint, ref: constraint.left, index, kind: 'constraint', fixed: rightForm.terms.size === 0 },
      slackFor(relation, evaluate(leftForm, baseline), evaluate(rightForm, baseline)),
      solution && evaluate(leftForm, solution), solution && evaluate(rightForm, solution));
  });
  model.variables.forEach((variable, index) => {
    if (variable.type !== 'continuous' && Math.abs(variable.original - Math.round(variable.original)) > tolerance) feasible = false;
    for (const [field, relation] of [['lower','>='],['upper','<=']]) {
      const limit = variable[field];
      if (!Number.isFinite(limit)) continue;
      measure({ name: field === 'lower' ? 'Minimum' : 'Maximum', ref: variable, kind: field, index,
        source: variable[field + 'Source'], relation, fixed: true, structural: variable.type === 'binary' },
        slackFor(relation, baseline[index], limit), solution?.[index], limit);
    }
  });
  return { feasible, rows };
}

export async function explore(model, result, rows, solve, active = () => true, progress = () => {}) {
  const candidates = rows.filter(row => row.fixed && !row.structural && row.relation !== '=' && row.limit > 0);
  if (!candidates.length) return { reason: 'No positive, fixed, individually relaxable limits were available for this comparison.' };
  if (candidates.length > 20) return { reason: 'More than 20 limits qualify. This bounded assessment cannot establish a primary bottleneck.' };
  const baseline = result.optimized.objective;
  async function sample(row, fraction) {
    const delta = (row.relation === '<=' ? 1 : -1) * row.limit * fraction;
    const variant = row.kind === 'constraint' ? {
      ...model, constraints: model.constraints.map((item, index) => index === row.index ?
        { ...item, form: { ...item.form, value: item.form.value - delta } } : item),
    } : { ...model, variables: model.variables.map((item, index) => index === row.index ?
      { ...item, [row.kind]: row.limit + delta } : item) };
    const trial = await solve(variant);
    const objective = trial.optimized?.objective;
    return { fraction, limit: row.limit + delta, objective,
      gain: objective === undefined ? undefined : improvement(model, baseline, objective), status: trial.status };
  }
  const comparisons = [];
  for (const row of candidates) {
    if (!active()) return null;
    progress(comparisons.length + 1, candidates.length);
    comparisons.push({ row, ...await sample(row, .05) });
  }
  if (!active()) return null;
  if (comparisons.some(item => item.gain === undefined)) return { comparisons, reason: 'Some trials did not establish an optimum. A primary bottleneck could not be ranked reliably.' };
  const ranked = [...comparisons].sort((a,b) => b.gain - a.gain);
  const [best, second] = ranked;
  const threshold = Math.max(1e-6, Math.abs(baseline) * 1e-10);
  if (best.gain <= threshold) return { comparisons, reason: 'No individual 5% relaxation produced a verified improvement. Joint limits or discrete thresholds may still matter.' };
  if (second && best.gain - second.gain <= Math.max(threshold, best.gain * .01)) {
    return { comparisons, reason: 'Several limits produced comparable gains. The comparison did not establish a unique primary bottleneck.' };
  }
  const response = [{ fraction: 0, limit: best.row.limit, objective: baseline, gain: 0, status: 'optimal' }];
  for (const fraction of [.01,.025,.05,.10,.20]) {
    if (!active()) return null;
    response.push(fraction === .05 ? best : await sample(best.row, fraction));
  }
  return { comparisons, primary: best.row, response };
}
