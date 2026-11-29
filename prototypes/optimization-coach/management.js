import { identifier } from './analysis.js';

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
export function operational(value) {
  if (!Number.isFinite(value)) return '—';
  if (value!==0 && Math.abs(value)<.000001) return value.toExponential(2);
  return new Intl.NumberFormat('en-US',{maximumFractionDigits:6}).format(value);
}
export const pct = fraction => fmt(fraction*100)+'%';
export function approximatePct(fraction) {
  const percent=fraction*100;
  return '≈'+(Math.abs(percent)>=1 ? new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(percent)+'%' : pct(fraction));
}
export const cleanLabel = label => label?.replace(/^Decision\s*:\s*/i,'');
export const conditionLabel = row => cleanLabel(row.name) || (row.kind==='integrality' ? 'Whole-number requirement' : 'Unnamed constraint');
export const conditionPriority = (row,assessment) =>
  assessment?.economic?.some(item=>identifier(item)===identifier(row)) ? 0 :
    row.binding || assessment?.candidates?.some(item=>identifier(item)===identifier(row)) ? 1 : 2;
export const capacityAvailable = (row,assessment) => row.kind==='constraint' && row.utilization!=null &&
  row.utilization<1 && conditionPriority(row,assessment)===2;
export const unusedCapacity = (rows,assessment) => rows.filter(row=>capacityAvailable(row,assessment))
  .sort((a,b)=>a.utilization-b.utilization)[0];
export const capacityPercent = unused => unused>=.01 ? Math.round(unused*100)+'%' : pct(unused);
export function infeasibilityNote(metrics) {
  if (metrics.feasible) return '';
  const reasons=metrics.violations.slice(0,3).map(row=>conditionLabel(row)+
    (!row.name || ['lower','upper','integrality'].includes(row.kind) ? ' ('+row.ref.cell+')' : '')+
    (row.kind==='integrality' ? ' requires whole numbers' : row.relation==='>=' ? ' fell short by '+fmt(row.amount) :
      row.relation==='=' ? ' missed by '+fmt(row.amount) : ' exceeded by '+fmt(row.amount)));
  const remaining=metrics.violations.length-reasons.length;
  return 'The original decision is infeasible. '+reasons.join('; ')+(remaining ? '; '+remaining+' more' : '')+
    '.';
}

export function advisorEvidence(result,assessment) {
  const { model,outcome,metrics }=result;
  const condition=row=>({name:conditionLabel(row).slice(0,120),sheet:row.ref.sheet,cell:row.ref.cell,kind:row.kind});
  const peak = samples => samples?.reduce((best,item)=>item.gain>(best?.gain??-Infinity) ? item : best,null);
  const point=item=>item && ({fraction:item.fraction,gain:item.gain,objective:item.objective,individualGain:item.individualGain});
  const selectedSamples=items=>items?.length ? [...new Set([0,Math.floor(items.length/2),items.length-1])]
    .map(index=>point(items[index])) : [];
  const spare=unusedCapacity(metrics.rows,assessment);
  return {
    hasDiscreteDecisions:model.variables.some(item=>item.type!=='continuous'),
    originalFeasible:metrics.feasible, originalCalculatedObjective:outcome.baseline.objective,
    optimalObjective:outcome.optimized.objective,
    improvement:metrics.feasible ? (model.direction==='minimize' ? -1 : 1)*(outcome.optimized.objective-outcome.baseline.objective) : null,
    violationCount:metrics.violations.length,
    violations:metrics.violations.slice(0,8).map(row=>({...condition(row),relation:row.relation,amount:row.amount,actual:row.actual,limit:row.limit})),
    classification:assessment?.classification ?? 'unclear',
    primary:assessment?.primary ? condition(assessment.primary) : null,
    availableCapacity:spare ? {...condition(spare),amount:spare.slack,fraction:1-spare.utilization} : null,
    illustrative:assessment?.illustrative ? condition(assessment.illustrative) : null,
    currentConditions:metrics.rows.slice(0,10).map(row=>({...condition(row),value:row.value,limit:row.limit,slack:row.slack,binding:row.binding})),
    economic:(assessment?.economic ?? []).slice(0,8).map(row=>({...condition(row),slack:row.slack,binding:row.binding})),
    coordinatedGroup:(assessment?.group ?? []).map(condition),
    observed:assessment?.observed ?? null,
    exploredBoundary:assessment?.testedBoundary ?? null,
    coordinatedObserved:assessment?.coordinatedObserved ?? null,
    individualSamples:selectedSamples(assessment?.response), coordinatedSamples:selectedSamples(assessment?.coordinated),
    assessmentLimitation:assessment?.reason ?? '',
    bestIndividual:point(peak(assessment?.response)),
    bestCoordinated:point(peak(assessment?.coordinated)),
  };
}

export function advisorFallback({evidence:e,direction,objective}) {
  const current=e.originalFeasible ? Number.isFinite(e.improvement) && sameValue(e.improvement,0) ?
    'The original plan already achieves the best modeled outcome under the existing limits.' :
    'Use the optimized plan as the reference for changes within current limits.' :
    'The original plan exceeds or misses at least one requirement. Start from the feasible optimized plan.';
  const best='The best feasible modeled '+objective+' is '+fmt(e.optimalObjective)+'.';
  const joint=e.bestCoordinated?.gain>0 ? ' Easing the limits together by '+pct(e.bestCoordinated.fraction)+
    ' '+(direction==='minimize' ? 'lowered modeled cost' : 'improved the modeled outcome')+' by '+fmt(e.bestCoordinated.gain)+'.' : '';
  const action=e.classification==='multiple' ? 'Compare options that ease the limits together. Check whether changing one resource would leave another limiting performance.' :
    e.classification==='single' && e.primary?.name ? 'Focus the first comparison on '+e.primary.name+' and check what it would cost to ease that limit.' :
    'Check which limits would materially change the outcome before committing resources.';
  return [['',current+' '+best+joint+'\n\n'+action+' Compare implementation and operating costs, risks and expected benefits before committing.']];
}
