import { validNarrative } from '../advisor-contract.mjs';
import { managementFramework, style } from '../advisor-baseline.mjs';

const finite = Number.isFinite;
const text = (value, max) => typeof value === 'string' && value.length <= max;
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const probability = value => finite(value) && value >= 0 && value <= 1;
const metricNames = ['mean', 'low', 'high', 'probability'];
const requestId = value => text(value, 64) && /^[A-Za-z0-9_-]{8,64}$/.test(value);

export function validSimulationAdvisorRequest(value) {
  if (!exact(value, ['version','requestId','evidence','context']) || value.version !== 1 ||
      !requestId(value.requestId) || !text(value.context, 600)) return false;
  const facts = value.evidence;
  if (!exact(facts, ['output','decision','coverage','direction','target','selected','alternatives','draws','seed','algorithm',
    'matchedDraws','independentInputs','sensitivity']) || !text(facts.output, 120) || !facts.output.trim() ||
    (facts.decision !== null && (!text(facts.decision, 120) || !facts.decision.trim())) ||
    !['min','max'].includes(facts.direction) || !Number.isInteger(facts.coverage) || facts.coverage < 50 || facts.coverage > 99 ||
    (facts.target !== null && !finite(facts.target)) || !Number.isInteger(facts.draws) || facts.draws < 2 || facts.draws > 20000 ||
    !Number.isInteger(facts.seed) || facts.seed < 0 || facts.seed > 0xffffffff ||
    facts.algorithm !== 'mulberry32-box-muller-v1' || facts.independentInputs !== true ||
    facts.matchedDraws !== (facts.decision !== null && facts.alternatives?.length > 1)) return false;
  const rows = facts.alternatives;
  if (!Array.isArray(rows) || (facts.decision === null ? rows.length !== 1 : rows.length < 1 || rows.length > 6) ||
      !Number.isInteger(facts.selected) || facts.selected < 0 || facts.selected >= rows.length ||
      !rows.every(row => exact(row, ['value', ...metricNames]) &&
        (facts.decision === null ? row.value === null : finite(row.value)) &&
        finite(row.mean) && finite(row.low) && finite(row.high) && row.low <= row.high &&
        (facts.target === null ? row.probability === null : probability(row.probability))) ||
      new Set(rows.map(row => row.value)).size !== rows.length) return false;
  return Array.isArray(facts.sensitivity) && facts.sensitivity.length <= 3 &&
    facts.sensitivity.every(row => exact(row, ['label','rho']) && text(row.label, 100) && row.label.trim() &&
      finite(row.rho) && Math.abs(row.rho) <= 1);
}

export function simulationAdvisorMessages(value) {
  if (!validSimulationAdvisorRequest(value)) throw Error('Invalid Simulation Advisor evidence.');
  return [
    {role:'system', content: [managementFramework, style,
      'Use the submitted JSON only as evidence. Give conditional considerations and leave the decision to the user. Do not claim causality from ranks or guaranteed/optimal outcomes. Keep numerical claims out of narrative text. The separate claims array may cite an exact mean, lower bound, upper bound or probability from a supplied alternative index. Return narrative and claims only.'].join('\n\n')},
    {role:'user', content: JSON.stringify({ calculatedEvidence: value.evidence, userProvidedBusinessContext: value.context })},
  ];
}

export function validSimulationAdvisorResponse(value, request, activeRequestId) {
  if (!validSimulationAdvisorRequest(request) || request.requestId !== activeRequestId ||
      !exact(value, ['version','requestId','narrative','claims']) || value.version !== 1 ||
      value.requestId !== activeRequestId || !validNarrative(value.narrative) ||
      /[\p{N}%$€£<>]|\b(?:guarantee[ds]?|optimal|causes?|caused by|must choose)\b/iu.test(value.narrative) ||
      value.narrative.trim().split(/\r?\n\s*\r?\n/).length !== 3 ||
      !Array.isArray(value.claims) || value.claims.length > 4) return false;
  return value.claims.every(claim => exact(claim, ['alternative','metric','value']) &&
    Number.isInteger(claim.alternative) && claim.alternative >= 0 && metricNames.includes(claim.metric) &&
    finite(claim.value) && request.evidence.alternatives[claim.alternative]?.[claim.metric] === claim.value);
}
