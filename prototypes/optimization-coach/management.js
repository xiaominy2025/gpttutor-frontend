const significant = new Intl.NumberFormat('en-US',{maximumSignificantDigits:3});
const compact = new Intl.NumberFormat('en-US',{minimumSignificantDigits:3,maximumSignificantDigits:3});
const integer = new Intl.NumberFormat('en-US',{maximumFractionDigits:0});

export function fmt(value) {
  if (!Number.isFinite(value)) return '—';
  const magnitude=Math.abs(value);
  if (magnitude>=1e3) {
    const scale=magnitude>=999500 ? 1e6 : 1e3;
    return compact.format(value/scale)+(scale===1e6 ? 'M' : 'K');
  }
  if (magnitude>0 && magnitude<.0001) return value.toExponential(2);
  return significant.format(value===0 ? 0 : value);
}
export const quantity = (value,type) => type!=='continuous' && Number.isFinite(value) &&
  Math.abs(value-Math.round(value))<=1e-6 ? integer.format(Math.round(value)) : fmt(value);
export const sameValue = (a,b) => Math.abs(a-b)<=Math.max(1e-9,Math.max(Math.abs(a),Math.abs(b))*Number.EPSILON*8);
export const pct = fraction => fmt(fraction*100)+'%';
export function approximatePct(fraction) {
  const percent=fraction*100;
  return '≈'+(Math.abs(percent)>=1 ? new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(percent)+'%' : pct(fraction));
}
export const cleanLabel = label => label?.replace(/^Decision\s*:\s*/i,'');
export const conditionLabel = row => cleanLabel(row.name) || (row.kind==='integrality' ? 'Whole-number requirement' : 'Unnamed constraint');
export function infeasibilityNote(metrics,original,includeReferences=false) {
  if (metrics.feasible) return '';
  const reasons=metrics.violations.slice(0,3).map(row=>conditionLabel(row)+
    (includeReferences || !row.name ? ' ('+row.ref.sheet+'!'+row.ref.cell+')' : '')+
    (row.kind==='integrality' ? ' requires whole numbers' : row.relation==='>=' ? ' fell short by '+fmt(row.amount) :
      row.relation==='=' ? ' missed by '+fmt(row.amount) : ' exceeded by '+fmt(row.amount)));
  const remaining=metrics.violations.length-reasons.length;
  return 'The original decision is infeasible. '+reasons.join('; ')+(remaining ? '; '+remaining+' more' : '')+
    '. Its calculated objective was '+fmt(original)+'.';
}

export function advisorEvidence(result,assessment) {
  const { model,outcome,metrics }=result;
  const condition=row=>({name:conditionLabel(row).slice(0,120),sheet:row.ref.sheet,cell:row.ref.cell,kind:row.kind});
  const peak = samples => samples?.reduce((best,item)=>item.gain>(best?.gain??-Infinity) ? item : best,null);
  const point=item=>item && ({fraction:item.fraction,gain:item.gain,objective:item.objective,individualGain:item.individualGain});
  return {
    originalFeasible:metrics.feasible, originalCalculatedObjective:outcome.baseline.objective,
    optimalObjective:outcome.optimized.objective,
    improvement:metrics.feasible ? (model.direction==='minimize' ? -1 : 1)*(outcome.optimized.objective-outcome.baseline.objective) : null,
    violationCount:metrics.violations.length,
    violations:metrics.violations.slice(0,8).map(row=>({...condition(row),relation:row.relation,amount:row.amount,actual:row.actual,limit:row.limit})),
    classification:assessment?.classification ?? 'unclear',
    primary:assessment?.primary ? condition(assessment.primary) : null,
    economic:(assessment?.economic ?? []).slice(0,8).map(row=>({...condition(row),slack:row.slack,binding:row.binding})),
    coordinatedGroup:(assessment?.group ?? []).map(condition),
    observed:assessment?.observed ?? null,
    bestIndividual:point(peak(assessment?.response)),
    bestCoordinated:point(peak(assessment?.coordinated)),
  };
}
