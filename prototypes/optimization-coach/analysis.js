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

export function practicalConditions(model,rows) {
  return rows.flatMap(row=>{
    if (row.structural || !row.fixed || row.relation==='=' || row.limit<=0) return [];
    const terms=row.kind==='constraint' ? [...row.form.terms] : [[row.index,1]];
    const step=terms.length && terms.every(([index])=>model.variables[index].type!=='continuous') ?
      Math.min(...terms.map(([,coefficient])=>Math.abs(coefficient))) : null;
    const epsilon=Math.max(tolerance,Math.max(Math.abs(row.value),Math.abs(row.limit))*Number.EPSILON*64);
    if (row.slack>epsilon && !(step && row.slack+epsilon<step)) return [];
    return [{...row,step,practical:row.slack>epsilon}];
  });
}

export async function explore(model,result,rows,solve,active=()=>true,progress=()=>{}) {
  const candidates=practicalConditions(model,rows);
  const baseline=result.optimized.objective;
  const cutoff=Math.max(1e-6,Math.abs(baseline)*Number.EPSILON*64);
  const zero={fraction:0,objective:baseline,gain:0,status:'optimal'};
  const cancelled=Symbol('relaxation stopped');
  const cache=new Map();
  const visible=({conditions,...point})=>point;
  const unverified=(reason, assessmentStatus='inconclusive')=>({classification:'unclear',candidates,reason,assessmentStatus});
  if (!candidates.length) return unverified('The current solution has no positive, fixed limit that is binding or practically exhausted.','no_current_candidates');
  if (candidates.length>6) return unverified('Too many limits are near exhaustion to isolate their economic effects in this assessment.','candidate_limit');

  async function sample(group,fraction) {
    if (!active()) throw cancelled;
    const key=group.map(identifier).sort().join(',')+'@'+fraction;
    if (!cache.has(key)) {
      const variant=relaxedModel(model,group,fraction);
      const trial=await solve(variant);
      if (!active()) throw cancelled;
      const objective=trial.optimized?.objective;
      cache.set(key,{fraction,objective,gain:objective==null ? null : improvement(model,baseline,objective),
        status:trial.status,conditions:objective==null ? [] : analyze(variant,trial).rows});
    }
    return cache.get(key);
  }
  async function trace(group) {
    let fraction=Math.min(...group.map(row=>row.step ? row.step/(2*row.limit) : Math.sqrt(Math.sqrt(Number.EPSILON))));
    const boundary=group.some(row=>row.relation==='>=') ? 1 : Infinity;
    const points=[zero];
    let observed=null,incomplete=false;
    for(let i=0;i<13;i++) {
      const next=Math.min(fraction,boundary);
      const point=await sample(group,next);
      if (point.gain==null || point.gain+cutoff<points.at(-1).gain) { incomplete=true; break; }
      points.push(point);
      const previous=points.at(-3);
      if (previous && point.gain>cutoff && point.gain-previous.gain<=cutoff) {
        const extended=Math.min(next*4,boundary);
        if (extended>next && group.some(row=>row.step)) {
          const confirmation=await sample(group,extended);
          if (confirmation.gain==null) { incomplete=true; break; }
          if (confirmation.gain-point.gain>cutoff) { fraction*=2; continue; }
        }
        let lo=points.findLast(item=>item.gain<point.gain-cutoff);
        let hi=points.find(item=>item.fraction>lo.fraction);
        for(let depth=0;depth<5;depth++) {
          const mid=await sample(group,(lo.fraction+hi.fraction)/2);
          if (mid.gain==null) { incomplete=true; break; }
          points.push(mid);
          if (mid.gain>=point.gain-cutoff) hi=mid; else lo=mid;
        }
        observed={lower:lo.fraction,upper:hi.fraction,confirmed:point.fraction,gain:hi.gain};
        break;
      }
      if (next===boundary) break;
      fraction*=2;
    }
    return {observed,incomplete,testedBoundary:Math.max(...points.map(item=>item.fraction)),
      points:points.filter(item=>!observed || item.fraction<=observed.upper).sort((a,b)=>a.fraction-b.fraction)};
  }

  async function chartPoints(trace,group) {
    const {points,observed,incomplete}=trace;
    const last=points.at(-1);
    const earlier=points.at(-3);
    if (observed || incomplete || !earlier || last.gain-earlier.gain<=cutoff) return points;
    // Choose the leading significant digit within the verified exploration range.
    const scale=10**Math.floor(Math.log10(last.fraction));
    const fraction=Number((Math.floor(last.fraction/scale)*scale).toPrecision(1));
    if (fraction>=last.fraction || fraction<=earlier.fraction) return points;
    const retained=points.filter(point=>point.fraction<fraction);
    const endpoint=await sample(group,fraction);
    if (endpoint.status!=='optimal' || endpoint.gain==null || endpoint.gain<=cutoff ||
        endpoint.gain+cutoff<retained.at(-1).gain || endpoint.gain>last.gain+cutoff) return points;
    return [...retained,endpoint];
  }

  try {
    const diagnostics=[];
    for (const row of candidates) {
      progress(diagnostics.length+1,candidates.length);
      diagnostics.push({row,...await trace([row])});
    }
    const verified=diagnostics.filter(item=>item.points.some(point=>point.gain>cutoff));
    const economic=new Map(verified.map(item=>[identifier(item.row),item.row]));
    const emerging=new Map();
    for (const test of verified) {
      if (!test.observed) continue;
      for (const row of practicalConditions(model,test.points.at(-1).conditions ?? [])) {
        const id=identifier(row);
        const original=rows.find(item=>identifier(item)===id);
        if (original && !candidates.some(item=>identifier(item)===id)) {
          emerging.set(id,{...original,step:row.step,emerges:true});
        }
      }
    }
    let group=[...candidates,...emerging.values()].slice(0,4);
    let coordinated=null;
    const omissionChecks=[];
    if (group.length>1) {
      const trial=await trace(group);
      const useful=trial.points.filter(point=>point.gain>cutoff);
      if (useful.length) {
        const levels=[...new Set([useful[0].fraction,useful.at(-1).fraction])];
        for(const row of [...group].reverse()) {
          if(group.length<2) break;
          const reduced=group.filter(item=>identifier(item)!==identifier(row));
          const checks=[];
          for(const fraction of levels) {
            const full=await sample(group,fraction),without=await sample(reduced,fraction);
            checks.push({fraction,difference:full.gain==null || without.gain==null ? null : full.gain-without.gain,cutoff});
          }
          if(checks.some(check=>check.difference==null || check.difference< -cutoff)) { group=[]; break; }
          const retained=checks.some(check=>check.difference>cutoff);
          omissionChecks.push({row,retained,checks});
          if(!retained) group=reduced;
        }
        if(group.length>1) {
          coordinated=await trace(group);
          for(const row of group) economic.set(identifier(row),row);
        }
      }
    }
    if(!economic.size) return unverified('Adaptive tests did not verify an economic gain from relaxing the current limits.',
      diagnostics.some(item=>item.incomplete) ? 'inconclusive' : 'no_verified_gain');
    if(economic.size===1 && (candidates.length>4 || diagnostics.some(item=>item.incomplete && !economic.has(identifier(item.row))))) {
      return unverified('One limit showed an improvement, but the other current candidates could not be ruled out.');
    }
    const single=economic.size===1;
    const primary=single ? [...economic.values()][0] : null;
    // Illustrate discrete exhaustion with positive slack when possible. Otherwise use workbook order.
    const eligible=verified.filter(item=>!coordinated || group.some(row=>identifier(row)===identifier(item.row)));
    const illustrative=primary ?? (eligible.find(item=>item.row.practical) ?? eligible[0])?.row ?? null;
    const individual=diagnostics.find(item=>illustrative && identifier(item.row)===identifier(illustrative));
    const response=individual ? await chartPoints(individual,[illustrative]) : [];
    async function pairedPoints(points) {
      const checked=[];
      const levels=[...new Set([...points.map(point=>point.fraction),
        ...(individual?.observed ? [individual.observed.upper] : [])])]
        .filter(fraction=>fraction<=points.at(-1).fraction).sort((a,b)=>a-b);
      for(const fraction of levels) {
        const full=fraction===0 ? zero : await sample(group,fraction);
        const alone=illustrative ? (fraction===0 ? zero : await sample([illustrative],fraction)) : null;
        if(full.gain==null || illustrative && (alone?.gain==null || full.gain+cutoff<alone.gain)) {
          return [];
        }
        checked.push({...visible(full),individualGain:alone?.gain});
      }
      return checked;
    }
    const chart=coordinated ? await chartPoints(coordinated,group) : [];
    let checked=coordinated ? await pairedPoints(chart) : [];
    if (coordinated && !checked.length && chart!==coordinated.points) checked=await pairedPoints(coordinated.points);
    return {classification:single ? 'single' : 'multiple',primary,illustrative,candidates,economic:[...economic.values()],
      diagnostics:diagnostics.map(item=>({...item,points:item.points.map(visible)})),omissionChecks,
      response:response.map(visible),observed:individual?.observed ?? null,
      testedBoundary:coordinated?.testedBoundary ?? individual?.testedBoundary,
      coordinatedObserved:coordinated?.observed ?? null,
      furtherPrimary:Boolean(individual && !individual.observed),group:checked.length ? group : [],coordinated:checked,
      reason:coordinated && !checked.length ? 'The coordinated comparison could not be verified at common sample levels.' :
        candidates.length>4 ? 'The coordinated diagnostic covered at most four current limits.' : ''};
  } catch(error) {
    if(error===cancelled) return null;
    throw error;
  }
}
