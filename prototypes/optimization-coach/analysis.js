const tolerance = 1e-6;
export const evaluate = (form, values) =>
  [...form.terms].reduce((value, [index, scale]) => value + scale * values[index], form.value);
export const improvement = (model, start, end) => (model.direction === 'minimize' ? -1 : 1) * (end - start);
const slackFor = (relation, lhs, rhs) =>
  relation === '<=' ? rhs - lhs : relation === '>=' ? lhs - rhs : -Math.abs(lhs - rhs);
export const address = (ref, primary) => ref.sheet === primary ? ref.cell : ref.sheet + '!' + ref.cell;
export const rowName = (row, primary) => row.name ? row.name.replace(/^Decision\s*:\s*/i,'') + ' · ' + address(row.ref, primary) : address(row.ref, primary);

export function analyze(model, result) {
  const baseline = result.baseline.variables;
  const solution = result.optimized?.variables;
  const violations = [];
  const rows = [];
  function measure(row, actual, originalLimit, value, limit) {
    const original=slackFor(row.relation,actual,originalLimit);
    if (original < -tolerance) violations.push({ name:row.name,ref:row.ref,kind:row.kind,relation:row.relation,amount:-original,actual,limit:originalLimit });
    if (!solution) return;
    const slack = slackFor(row.relation, value, limit);
    rows.push({ ...row, value, limit, slack, binding: slack <= tolerance,
      utilization: row.relation === '<=' && limit > 0 && value >= 0 ? value / limit : null });
  }
  model.constraints.forEach((constraint, index) => {
    const { leftForm, rightForm, relation } = constraint;
    measure({ ...constraint, ref: constraint.left, index, kind: 'constraint', fixed: rightForm.terms.size === 0 },
      evaluate(leftForm, baseline), evaluate(rightForm, baseline),
      solution && evaluate(leftForm, solution), solution && evaluate(rightForm, solution));
  });
  model.variables.forEach((variable, index) => {
    const fractional=Math.abs(variable.original-Math.round(variable.original));
    if (variable.type !== 'continuous' && fractional > tolerance) {
      violations.push({name:'Whole-number requirement',ref:variable,kind:'integrality',amount:fractional,actual:variable.original});
    }
    for (const [field, relation] of [['lower','>='],['upper','<=']]) {
      const limit = variable[field];
      if (!Number.isFinite(limit)) continue;
      measure({ name: field === 'lower' ? 'Minimum' : 'Maximum', ref: variable, kind: field, index,
        source: variable[field + 'Source'], relation, fixed: true, structural: variable.type === 'binary' },
        baseline[index], limit, solution?.[index], limit);
    }
  });
  return { feasible:violations.length===0, rows, violations };
}

export const identifier = row => row.kind + ':' + row.index;
export function relaxedModel(model, rows, fraction) {
  const deltas = new Map(rows.map(row => [identifier(row),(row.relation === '<=' ? 1 : -1) * row.limit * fraction]));
  return { ...model,
    constraints: model.constraints.map((row,index) => {
      const delta = deltas.get('constraint:' + index);
      if (delta === undefined) return row;
      return { ...row, rightForm:{ ...row.rightForm,value:row.rightForm.value + delta },
        form:{ ...row.form,value:row.form.value - delta } };
    }),
    variables: model.variables.map((variable,index) => {
      const lower = deltas.get('lower:' + index), upper = deltas.get('upper:' + index);
      return lower === undefined && upper === undefined ? variable :
        { ...variable, lower:variable.lower + (lower ?? 0), upper:variable.upper + (upper ?? 0) };
    }),
  };
}

export async function explore(model, result, rows, solve, active = () => true, progress = () => {}) {
  const candidates = rows.filter(row => row.fixed && !row.structural && row.relation !== '=' && row.limit > 0);
  if (!candidates.length) return { classification:'unclear',reason:'No positive, fixed, individually relaxable limits were available for this comparison.' };
  if (candidates.length > 20) return { classification:'unclear',reason:'More than 20 limits qualify. This bounded assessment cannot establish which limits dominate.' };
  const baseline = result.optimized.objective;
  const threshold = Math.max(1e-6, Math.abs(baseline)*1e-10);
  const zero = {fraction:0,objective:baseline,gain:0,status:'optimal'};
  const cache = new Map();
  async function sample(group, fraction) {
    if (!active()) return null;
    const id = group.map(identifier).sort().join(',')+'@'+fraction;
    if (!cache.has(id)) {
      const variant = relaxedModel(model,group,fraction);
      const trial = await solve(variant);
      const objective = trial.optimized?.objective;
      const conditions = objective === undefined ? [] : analyze(variant,trial).rows;
      cache.set(id,{fraction,objective,gain:objective === undefined ? undefined : improvement(model,baseline,objective),
        status:trial.status,conditions});
    }
    const first = group[0];
    return { ...cache.get(id), limit:first.limit*(1 + (first.relation === '<=' ? fraction : -fraction)) };
  }
  const comparisons = [];
  for (const row of candidates) {
    if (!active()) return null;
    progress(comparisons.length+1,candidates.length);
    const point = await sample([row],.05);
    if (!point || !active()) return null;
    const { conditions, ...comparison } = point;
    comparisons.push({ row,...comparison });
  }
  if (comparisons.some(item => item.gain === undefined)) return {classification:'unclear',comparisons,
    reason:'Some individual trials did not establish an optimum, so the limiting conditions could not be ranked reliably.'};
  const ranked = [...comparisons].sort((a,b)=>b.gain-a.gain);
  const [best,second] = ranked;
  const tied = second && best.gain-second.gain <= Math.max(threshold,best.gain*.01);
  const primary = best.gain > threshold && !tied ? best.row : null;
  const material = ranked.filter(item => item.gain > Math.max(threshold,best.gain*.05)).map(item => item.row);
  const samples = [];
  let observed = null;
  let endpoint = [];
  let furtherPrimary = false;
  let individualIncomplete = false;

  if (primary) {
    for (const fraction of [.0025,.005,.01,.02,.04,.08,.16,.20]) {
      const point = await sample([primary],fraction);
      if (!point || !active()) return null;
      if (point.gain === undefined) { individualIncomplete = true; break; }
      samples.push(point);
      const [previous, before] = samples.slice(0,-1).reverse();
      const flat = previous && before && point.gain > threshold &&
        point.gain - before.gain <= Math.max(threshold,point.gain*.002);
      if (!flat) continue;
      let lo = samples.findLast(item => item.gain < point.gain-Math.max(threshold,point.gain*.002)) ?? zero;
      let hi = samples.find(item => item.fraction>lo.fraction) ?? point;
      for (let i=0;i<4;i++) {
        const middle = await sample([primary],(lo.fraction+hi.fraction)/2);
        if (!middle || !active()) return null;
        if (middle.gain === undefined) { individualIncomplete = true; break; }
        samples.push(middle);
        if (middle.gain >= point.gain-Math.max(threshold,point.gain*.002)) hi=middle;
        else lo=middle;
      }
      observed = {lower:lo.fraction,upper:hi.fraction,confirmed:point.fraction,gain:hi.gain};
      endpoint = hi.conditions;
      break;
    }
    if (!endpoint.length) endpoint = samples.at(-1)?.conditions ?? [];
    furtherPrimary = !observed && samples.length > 0;
  }
  const endpointById = new Map(endpoint.map(row=>[identifier(row),row]));
  const near = candidates.filter(row => {
    const at = endpointById.get(identifier(row)) ?? row;
    return at.slack <= Math.max(tolerance,.025*row.limit);
  });
  const selected = [...new Map([...material,...near].map(row=>[identifier(row),row])).values()].slice(0,4);
  let group = primary && !selected.some(row=>identifier(row)===identifier(primary)) ?
    [primary,...selected].slice(0,4) : selected;
  let coordinated = [];
  let problem = '';
  const omissionChecks = [];
  const displayEnd = observed ? Math.min(.20,Math.max(.05,observed.upper*2)) : .08;
  if (group.length>1) {
    const probes=[...new Set([.05,displayEnd,...(observed ? [observed.upper] : [])])];
    const testedGroup=group;
    // Keep each secondary limit only when omitting it costs objective value in the remaining group.
    for (const row of testedGroup) {
      if (group.length<2 || primary && identifier(row)===identifier(primary)) continue;
      const reduced=group.filter(item=>identifier(item)!==identifier(row));
      const checks=[];
      for (const fraction of probes) {
        const full=await sample(group,fraction), without=await sample(reduced,fraction);
        if (!full || !without || !active()) return null;
        const difference=full.gain==null || without.gain==null ? null : full.gain-without.gain;
        const cutoff=Math.max(threshold, Math.abs(full.gain ?? 0)*.001);
        checks.push({fraction,difference,cutoff});
      }
      if (checks.some(check=>check.difference===null || check.difference< -threshold)) {
        problem='A group member could not be verified by an omission test. The coordinated chart was withheld.';
        group=[]; break;
      }
      const contributes=checks.some(check=>check.difference>check.cutoff);
      omissionChecks.push({row,retained:contributes,checks});
      if (!contributes) group=reduced;
    }
  }
  if (group.length > 1) {
    const diagnostic = await sample(group,.05);
    if (!diagnostic || !active()) return null;
    if (diagnostic.gain === undefined) problem = 'The coordinated diagnostic did not establish an optimum.';
    else if (diagnostic.gain < Math.max(0,best.gain)-threshold) {
      problem = 'The coordinated solve returned a lower objective improvement than its individual comparison; results were withheld for verification.';
    } else if (diagnostic.gain > Math.max(0,best.gain)+threshold) {
      const target = displayEnd;
      const fractions = [...new Set([.005,.01,.025,.05,target, ...(observed ? [observed.upper] : [])])].sort((a,b)=>a-b);
      for (const fraction of fractions) {
        const together = await sample(group,fraction);
        const individual = primary ? await sample([primary],fraction) : null;
        if (!together || !active()) return null;
        if (together.gain === undefined || primary && individual?.gain === undefined ||
            together.gain < (individual?.gain ?? 0)-threshold) {
          problem = 'One coordinated chart sample could not be verified. The coordinated chart was withheld.';
          coordinated = []; break;
        }
        coordinated.push({ ...together,individualGain:individual?.gain });
      }
    }
  }
  const multiple = coordinated.length > 0 || material.length > 1;
  const response = [zero,...samples].filter(item => !observed || item.fraction <= observed.upper)
    .sort((a,b)=>a.fraction-b.fraction).map(({conditions,...point})=>point);
  const baselineById = new Map(candidates.map(row=>[identifier(row),row]));
  const endpointConditions = near.filter(row=>!primary || identifier(row)!==identifier(primary)).map(row=>{
    const next=endpointById.get(identifier(row));
    return {row,slack:next?.slack ?? row.slack,newlyBinding:Boolean(next?.binding && !baselineById.get(identifier(row)).binding)};
  });
  return { classification:multiple ? 'multiple' : primary ? 'single' : 'unclear',
    primary, comparisons, response, observed, furtherPrimary, individualIncomplete, endpointConditions, omissionChecks,
    economic: [...new Map([...material,...(coordinated.length ? group : [])].map(row=>[identifier(row),row])).values()],
    group:coordinated.length ? group : [], coordinated:coordinated.length ?
      [{...zero,individualGain:primary ? 0 : undefined},...coordinated.map(({conditions,...point})=>point)] : [],
    reason:problem || (!multiple && !primary ?
      'No individual 5% relaxation produced a verified material improvement, and this bounded comparison did not establish a coordinated opportunity.' : ''),
  };
}
