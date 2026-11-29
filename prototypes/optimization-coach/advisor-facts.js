import { achievableObjective, businessCondition, capacityPercent, fmt, pct, sameValue } from './management.js';

export function advisorFacts({evidence:e,direction,objective}) {
  const facts={};
  const add=(key,text)=>{ facts[key]=text; };
  const action=direction==='minimize' ? 'lowered the modeled cost' : 'improved the modeled outcome';
  if (e.originalFeasible) {
    if (Number.isFinite(e.improvement) && !sameValue(e.improvement,0)) {
      add('currentPlanGain','Under the existing limits, optimization '+action+' by '+fmt(e.improvement)+'.');
    } else {
      add('currentPlanGain','The original plan already achieves the best modeled outcome under the existing limits.');
    }
  } else {
    const details=e.violations?.map(item=>businessCondition(item)+(item.relation==='<=' ? ' was exceeded by ' :
      item.relation==='>=' ? ' fell short by ' : ' was missed by ')+fmt(item.amount)+(item.unit==='hours' ? ' hours' : ''));
    add('originalFeasibility',details?.length ? 'The original plan is infeasible because '+new Intl.ListFormat('en').format(details)+'.' :
      'The original plan is infeasible.');
  }
  add('bestOutcome',objective ? 'Under current constraints, the '+achievableObjective(objective,direction)+' is '+fmt(e.optimalObjective)+'.' :
    'The best feasible modeled '+(direction==='minimize' ? 'cost' : 'outcome')+' is '+fmt(e.optimalObjective)+'.');
  if (e.availableCapacity?.fraction>0) add('availableCapacity','About '+capacityPercent(e.availableCapacity.fraction)+
    ' of '+businessCondition(e.availableCapacity)+' remains unused under the optimized plan.');
  const sample=(key,point,subject)=>{
    if (point?.gain>0) add(key,'At '+pct(point.fraction)+' relaxation, '+subject+' '+action+' by '+fmt(point.gain)+'.');
  };
  sample('oneLimit',e.bestIndividual,e.illustrative ? 'easing the constraint on '+businessCondition(e.illustrative)+' alone' : 'easing one constraint');
  const group=e.coordinatedGroup?.map(businessCondition);
  sample('jointLimits',e.bestCoordinated,group?.length ? 'easing '+new Intl.ListFormat('en').format(group)+' together' : 'easing the limits together');
  return facts;
}

export function advisorError(category,rule) {
  return Object.assign(new Error(category==='facts' ? 'Advisor response failed the evidence check.' :
    'Advisor response structure was invalid.'),{category,rule});
}

export function checkAdvisorProse(text,evidence) {
  const original=/\b(?:original|starting|initial) (?:production |operating |decision )?(?:plan|mix|decision)\b/i;
  const clauses=text.split(/(?<=[.!?;])\s+|\n/);
  for (const clause of clauses) {
    if (original.test(clause)) {
      const infeasible=/\b(?:infeasible|not feasible|exceeds? .*\blimit|violates? .*\bconstraint)\b/i.test(clause);
      const feasible=/\b(?:is|was|remains|already) feasible\b|\b(?:fits|respects|meets) (?:all |the |existing |current )*(?:limits|constraints)\b/i.test(clause);
      if (evidence.originalFeasible ? infeasible : feasible && !infeasible) throw advisorError('facts','original_feasibility');
    }
    if (evidence.classification==='multiple' && /\b(?:is|are) (?:the |a )?(?:only|sole|unique|single|lone|dominant|primary) (?:\w+ ){0,3}bottleneck\b/i.test(clause) &&
      !/\b(?:assuming|if|not|rather than)\b/i.test(clause)) throw advisorError('facts','bottleneck_classification');
    if (evidence.classification==='single' && evidence.primary?.name &&
      /\bis (?:the |a )(?:\w+ ){0,3}bottleneck\b/i.test(clause) &&
      evidence.currentConditions?.some(row=>row.name!==evidence.primary.name &&
        clause.toLowerCase().includes(row.name.toLowerCase())) &&
      !/\b(?:if|whether|could|may|not)\b/i.test(clause)) throw advisorError('facts','unsupported_bottleneck');
    if (evidence.classification==='unclear' && /\b(?:is|are) (?:the |a |an )?(?:clear |dominant |main |primary )?(?:economic )?bottlenecks?\b/i.test(clause) &&
      !/\b(?:if|whether|could|may|no)\b/i.test(clause)) throw advisorError('facts','bottleneck_classification');
    const certainty=/\b(?:guarantees?|will deliver|will generate|will yield|will pay for itself|is the optimal investment)\b/i.exec(clause);
    if (certainty && !/\b(?:if|whether|verify|test|check|not|no)\b/i.test(clause.slice(0,certainty.index))) {
      throw advisorError('facts','unsupported_certainty');
    }
  }
}
