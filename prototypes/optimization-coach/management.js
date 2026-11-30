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
export const sentenceCase = text => text.charAt(0).toUpperCase()+text.slice(1);
const words = label => label?.trim().replace(/[-_]+/g,' ').replace(/\s+/g,' ').toLowerCase();
const laborHours = /^(?:(?:direct|assembly|production) )?(?:labor|labour|staff) (?:(?:man|person|work) )?hours?(?: (?:available|capacity|limit))?$/;
const productionVolume = /^(?:(?:total )?(?:production|manufacturing) capacity|(?:total )?units to (?:make|produce|manufacture))$/;

export function businessCondition(row) {
  const name=conditionLabel(row);
  const normalized=words(name);
  if (row.kind==='constraint' && row.relation==='<=' && laborHours.test(normalized)) {
    return normalized.startsWith('assembly ') ? 'assembly labor availability' : 'labor availability';
  }
  if (row.kind==='constraint' && row.relation==='<=' && productionVolume.test(normalized)) return 'production capacity';
  return name;
}

export function businessObjective(label) {
  const normalized=words(label);
  if (/^(?:total |production |net |gross |operating )?(?:profit|costs?|revenue|margin)$/.test(normalized ?? '')) {
    return normalized.replace(/^total /,'');
  }
  return label?.trim() || 'objective';
}

export function achievableObjective(label,direction) {
  return (direction==='minimize' ? 'minimum' : 'maximum')+' achievable '+businessObjective(label);
}
export const conditionPriority = (row,assessment) =>
  assessment?.economic?.some(item=>identifier(item)===identifier(row)) ? 0 :
    row.binding || assessment?.candidates?.some(item=>identifier(item)===identifier(row)) ? 1 : 2;
export const capacityAvailable = (row,assessment) => row.kind==='constraint' && row.utilization!=null &&
  row.utilization<1 && conditionPriority(row,assessment)===2;
export const unusedCapacity = (rows,assessment) => rows.filter(row=>capacityAvailable(row,assessment))
  .sort((a,b)=>a.utilization-b.utilization)[0];
export const capacityPercent = unused => unused>=.01 ? Math.round(unused*100)+'%' : pct(unused);
export function infeasibilityNote(metrics,management=false) {
  if (metrics.feasible) return '';
  const reasons=metrics.violations.slice(0,3).map(row=>sentenceCase(management ? businessCondition(row) : conditionLabel(row))+
    (!row.name || ['lower','upper','integrality'].includes(row.kind) ? ' ('+row.ref.cell+')' : '')+
    (row.kind==='integrality' ? ' requires whole numbers' : (row.relation==='>=' ? ' fell short by ' :
      row.relation==='=' ? ' missed by ' : management ? ' was exceeded by ' : ' exceeded by ')+fmt(row.amount)+
      (management && laborHours.test(words(row.name)) ? ' hours' : '')));
  const remaining=metrics.violations.length-reasons.length;
  return 'The original plan is infeasible. '+reasons.join('. ')+(remaining ? '. '+remaining+' additional violations' : '')+
    '.';
}

export const operationalResourceCategories = ['production capacity','labor capacity','labor availability','minimum inventory','maximum inventory'];

export function constraintCategories(rows = []) {
  return [...new Set(rows.filter(row=>row.kind==='constraint').map(row=>businessCondition(row).toLowerCase())
    .filter(name=>operationalResourceCategories.includes(name)))];
}

export function advisorEvidence(result,assessment) {
  const { model,outcome,metrics }=result;
  const condition=row=>({name:businessCondition(row).slice(0,120),sheet:row.ref.sheet,cell:row.ref.cell,kind:row.kind});
  const peak = samples => samples?.reduce((best,item)=>item.gain>(best?.gain??-Infinity) ? item : best,null);
  const point=item=>item && ({fraction:item.fraction,gain:item.gain,objective:item.objective,individualGain:item.individualGain});
  const selectedSamples=items=>items?.length ? [...new Set([0,Math.floor(items.length/2),items.length-1])]
    .map(index=>point(items[index])) : [];
  const spare=unusedCapacity(metrics.rows,assessment);
  return {
    hasDiscreteDecisions:model.variables.some(item=>item.type!=='continuous'),
    originalFeasible:metrics.feasible, originalCalculatedObjective:outcome.baseline.objective,
    optimalObjective:outcome.optimized.objective,
    improvement:metrics.feasible ? (model.direction==='minimize' ? -1 : 1)*(sameValue(outcome.optimized.objective,outcome.baseline.objective) ? 0 : outcome.optimized.objective-outcome.baseline.objective) : null,
    violationCount:metrics.violations.length,
    violations:metrics.violations.slice(0,8).map(row=>({...condition(row),relation:row.relation,amount:row.amount,actual:row.actual,limit:row.limit,
      unit:laborHours.test(words(row.name)) ? 'hours' : undefined})),
    classification:assessment?.classification ?? 'unclear',
    primary:assessment?.primary ? condition(assessment.primary) : null,
    availableCapacity:spare ? {...condition(spare),amount:spare.slack,fraction:1-spare.utilization} : null,
    illustrative:assessment?.illustrative ? condition(assessment.illustrative) : null,
    currentConditions:metrics.rows.slice(0,10).map(row=>({...condition(row),value:row.value,limit:row.limit,slack:row.slack,binding:row.binding})),
    economic:(assessment?.economic ?? []).slice(0,8).map(row=>({...condition(row),slack:row.slack,binding:row.binding})),
    coordinatedGroup:(assessment?.group ?? []).map(condition),
    observed:assessment?.observed ?? null,
    furtherPrimary:Boolean(assessment?.furtherPrimary),
    exploredBoundary:assessment?.testedBoundary ?? null,
    coordinatedObserved:assessment?.coordinatedObserved ?? null,
    individualSamples:selectedSamples(assessment?.response), coordinatedSamples:selectedSamples(assessment?.coordinated),
    assessmentLimitation:assessment?.reason ?? '',
    assessmentStatus:assessment?.assessmentStatus,
    configuredResourceCategories:constraintCategories(metrics.rows),
    inventoryCarryover:result.interpretation?.inventoryCarryover === true,
    inventoryCarryingCost:result.interpretation?.inventoryCarryingCost === true,
    planningQuarters:result.interpretation?.quarters,
    bestIndividual:point(peak(assessment?.response)),
    bestCoordinated:point(peak(assessment?.coordinated)),
  };
}

export function advisorFallback({evidence:e,direction,objective}) {
  const current=e.originalFeasible ? Number.isFinite(e.improvement) && sameValue(e.improvement,0) ?
    'The original plan already achieves the best modeled outcome under the existing limits.' :
    'Use the optimized plan as the reference for changes within current limits.' :
    'The original plan exceeds or misses at least one requirement. Start from the feasible optimized plan.';
  const best='The '+achievableObjective(objective,direction)+' is '+fmt(e.optimalObjective)+'.';
  const actionVerb=direction==='minimize' ? 'lowered modeled cost' : 'improved the modeled outcome';
  const trial=e.bestCoordinated?.gain>0 ? ' Easing the constraints together by '+pct(e.bestCoordinated.fraction)+
    ' '+actionVerb+' by '+fmt(e.bestCoordinated.gain)+
    (Number.isFinite(e.bestCoordinated.individualGain) && e.illustrative ?
      ', versus '+fmt(e.bestCoordinated.individualGain)+' from easing '+e.illustrative.name+' alone at the same level.' : '.') :
    e.bestIndividual?.gain>0 && e.illustrative ? ' Easing '+e.illustrative.name+' by '+pct(e.bestIndividual.fraction)+' '+actionVerb+
      ' by '+fmt(e.bestIndividual.gain)+'.' : '';
  const action=e.classification==='multiple' ? 'Compare options that ease the limits together. Check whether changing one resource would leave another limiting performance.' :
    e.classification==='single' && e.primary?.name ? 'Focus the first comparison on '+e.primary.name+' and check what it would cost to ease that limit.' :
    'Check which limits would materially change the outcome before committing resources.';
  return [['',current+' '+best+trial+'\n\n'+action+' Compare implementation and operating costs, risks and expected benefits before committing.']];
}
