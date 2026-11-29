import { achievableObjective, businessCondition, businessObjective, capacityPercent, fmt, pct, sameValue } from './management.js';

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
  if (e.classification==='single' && facts.availableCapacity && facts.oneLimit && e.illustrative) {
    add('focusedOpportunity','With about '+capacityPercent(e.availableCapacity.fraction)+' of '+businessCondition(e.availableCapacity)+
      ' unused in the optimized plan, the '+pct(e.bestIndividual.fraction)+' test of '+businessCondition(e.illustrative)+' alone '+action+
      ' by '+fmt(e.bestIndividual.gain)+'.');
  }
  const group=e.coordinatedGroup?.map(businessCondition);
  sample('jointLimits',e.bestCoordinated,group?.length ? 'easing '+new Intl.ListFormat('en').format(group)+' together' : 'easing the limits together');
  const joint=e.bestCoordinated;
  if (joint?.gain>0 && Number.isFinite(joint.individualGain) && joint.individualGain>=0 &&
      joint.gain>joint.individualGain && !sameValue(joint.gain,joint.individualGain) && e.illustrative && group?.length>1) {
    const outcome=businessObjective(objective);
    const measure=/\bprofit$/.test(outcome) ? 'modeled profit gain' : direction==='minimize' ? 'modeled cost reduction' : 'modeled gain';
    add('comparison','At the same '+pct(joint.fraction)+' tested relaxation, the '+measure+' was '+fmt(joint.gain)+
      ' with coordinated relief across '+new Intl.ListFormat('en').format(group)+', versus '+
      fmt(joint.individualGain)+' with relief of '+businessCondition(e.illustrative)+' alone.');
  }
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
    const deniesGain=/\b(?:no (?:modeled |tested |verified )?(?:gain|improvement)(?: was)? (?:found|observed|verified|shown)|(?:did not|does not) (?:show|produce|verify) (?:any |a )?(?:modeled )?(?:gain|improvement))\b/i;
    if (deniesGain.test(clause) && !/\b(?:small|smaller|first|initial|isolated|between|beyond)\b/i.test(clause)) {
      const gain=/\b(?:joint|coordinated|together)\b/i.test(clause) ? evidence.bestCoordinated?.gain :
        /\b(?:individual|alone|one constraint)\b/i.test(clause) ? evidence.bestIndividual?.gain : null;
      if (gain>0) throw advisorError('facts','denied_tested_gain');
    }
    if (original.test(clause)) {
      const infeasible=/\b(?:infeasible|not feasible|exceeds? .*\blimit|violates? .*\bconstraint)\b/i.test(clause);
      const feasible=/\b(?:is|was|remains|already) feasible\b|\b(?:fits|respects|meets) (?:all |the |existing |current )*(?:limits|constraints)\b/i.test(clause);
      if (evidence.originalFeasible ? infeasible : feasible && !infeasible) throw advisorError('facts','original_feasibility');
      const optimal=/\b(?:is|was) (?:already )?optimal\b|\balready (?:achieves?|attains?) the (?:best|maximum|minimum)\b/i.test(clause);
      const suboptimal=/\b(?:is|was) (?:suboptimal|not optimal)\b/i.test(clause);
      const knownOptimal=evidence.originalFeasible && Number.isFinite(evidence.improvement) && sameValue(evidence.improvement,0);
      if ((optimal && (!evidence.originalFeasible || (Number.isFinite(evidence.improvement) && !knownOptimal))) ||
          (suboptimal && knownOptimal)) throw advisorError('facts','original_optimality');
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
