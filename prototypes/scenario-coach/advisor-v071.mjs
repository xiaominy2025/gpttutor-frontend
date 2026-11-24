import { buildAdvisorContext } from './advisor-context.mjs';
import { directionEvidence } from './advisor-direction-evidence.mjs';
import { editorialSystem } from './advisor-v069.mjs';

export const sensitivityContextVersion = 'scenario-advisor-context-v071';
export const relationshipVersion = 'scenario-economic-relationships-v1';
export const sensitivityPromptVersion = 'scenario-management-v071-sensitivity';
export const sensitivityPrompt = editorialSystem.replace('You advise an experienced manager facing an economic decision.',
  'You specialize in applying scenario and sensitivity analysis to management decisions.')
  .replace('Select ideas that matter to this case.', 'Prioritize the information check most likely to change the decision, or favor execution when more analysis adds little. A baseline boundary can inform reassessment. Respect irreversible commitments and keep dominance scoped to evaluated cases.')
  .replace('100–160', '120–180');

const precision = (value) => Number(value.toPrecision(12));

export function economicRelationships(facts) {
  const direction = { min: -1, max: 1 }[facts.direction];
  if (!direction || !facts.outcomes.length) return {};
  const { calculated } = directionEvidence(facts, '');
  const bestFirst = (a, b) => direction * (b.value - a.value);
  const extrema = (field) => {
    const ranked = facts.outcomes.map((row) => ({ scenario: row.scenario, value: row[field] })).sort(bestFirst);
    return { leastFavorable: ranked.at(-1), mostFavorable: ranked[0] };
  };
  const original = extrema('original');
  const result = { originalAbsoluteOutcomes: original };
  const ref = facts.outcomes.filter(({ scenario }) => scenario === facts.reference);
  if (ref.length === 1 && calculated.referenceExposure) {
    result.originalScenarioExposureRelativeToReference = {
      scenario: ref[0].scenario, referenceOutcome: ref[0].original, ...calculated.referenceExposure,
    };
  }
  const comparisons = calculated.userAlternative?.comparisons;
  if (comparisons?.length && comparisons.every(([, , value]) => Number.isFinite(value))) {
    const alternative = extrema('alternative');
    const effect = ([scenario, original, alternative, alternativeMinusOriginal, objectiveEffect]) =>
      ({ scenario, original, alternative, alternativeMinusOriginal, objectiveEffect });
    const ranked = comparisons.map(effect).sort((a, b) =>
      direction * (b.alternativeMinusOriginal - a.alternativeMinusOriginal));
    const counts = { improves: 0, worsens: 0, unchanged: 0 };
    for (const row of ranked) counts[row.objectiveEffect]++;
    const compareExtrema = (key) => {
      const alternativeMinusOriginal = precision(alternative[key].value - original[key].value);
      return { original: original[key], alternative: alternative[key], alternativeMinusOriginal,
        objectiveEffect: !alternativeMinusOriginal ? 'unchanged' : direction * alternativeMinusOriginal > 0 ? 'improves' : 'worsens' };
    };
    result.matchedScenarioDecisionEffects = {
      counts, ...(counts.improves > 0 && counts.worsens === 0 && { alternativeNoWorseAndSometimesBetter: true }),
      ...(counts.worsens > 0 && counts.improves === 0 && { originalNoWorseAndSometimesBetter: true }),
      ...(counts.improves && { largestImprovement: ranked[0] }),
      ...(counts.worsens && { largestDeterioration: ranked.at(-1) }),
      ...(ref.length === 1 && { reference: ranked.find((row) => row.scenario === ref[0].scenario) }),
    };
    result.decisionExtremaComparisonAcrossEvaluatedScenarios = {
      leastFavorable: compareExtrema('leastFavorable'), mostFavorable: compareExtrema('mostFavorable'),
    };
  }
  return result;
}

export function buildSensitivityContext(insights, options) {
  const built = buildAdvisorContext(insights, { ...options, magnitudes: true });
  const { generationContext: context, validationFacts: facts } = built;
  const { uncertainty, evaluatedAlternative } = context.discoverInsights;
  const relationships = economicRelationships(facts);
  const symbol = facts.sensitivity?.inputFormat?.split(';')[0].includes('%') ? '%' : undefined;
  if (facts.sensitivity) {
    const { spread, nextSpread, range } = facts.sensitivity;
    uncertainty.sampledOutcomeSpread = precision(spread);
    uncertainty.testedInputRange = { values: range.map((value) => precision(symbol ? value * 100 : value)),
      ...(symbol && { unit: symbol }) };
    if (nextSpread > 0 && Number.isFinite(spread / nextSpread)) {
      uncertainty.leadingToNextSampledSpreadRatio = precision(spread / nextSpread);
    }
  }
  if (facts.alternative?.spread !== undefined && facts.sensitivity) {
    uncertainty.alternativeSampledOutcomeSpread = precision(facts.alternative.spread);
  }
  if (relationships.matchedScenarioDecisionEffects) {
    delete evaluatedAlternative.effectMagnitudes;
    delete evaluatedAlternative.keyCases;
    delete evaluatedAlternative.testedTradeoff;
  }
  const { originalExposure } = context.discoverInsights;
  delete context.discoverInsights.originalExposure;
  delete context.interpretation;
  if (relationships.originalScenarioExposureRelativeToReference) {
    const exposure = relationships.originalScenarioExposureRelativeToReference;
    exposure.balance = originalExposure.balance;
    if (originalExposure.largerToSmallerRatio) exposure.largerToSmallerRatio = originalExposure.largerToSmallerRatio;
  }
  const matched = relationships.matchedScenarioDecisionEffects;
  if (matched) {
    const { largestImprovement, largestDeterioration, reference, ...summary } = matched;
    const compactEffect = (row) => row && [row.scenario, row.original, row.alternative, row.alternativeMinusOriginal, row.objectiveEffect];
    relationships.matchedScenarioDecisionEffects = {
      ...summary, columns: ['case', 'original', 'alternative', 'delta', 'effect'],
      largestImprovement: compactEffect(largestImprovement), largestDeterioration: compactEffect(largestDeterioration),
      reference: compactEffect(reference),
    };
    const extrema = relationships.decisionExtremaComparisonAcrossEvaluatedScenarios;
    const compactExtremum = ({ original, alternative, alternativeMinusOriginal, objectiveEffect }) =>
      ({ original: [original.scenario, original.value], alternative: [alternative.scenario, alternative.value],
        delta: alternativeMinusOriginal, effect: objectiveEffect });
    relationships.decisionExtremaComparisonAcrossEvaluatedScenarios = {
      leastFavorable: compactExtremum(extrema.leastFavorable), mostFavorable: compactExtremum(extrema.mostFavorable),
    };
    delete relationships.originalAbsoluteOutcomes;
  }
  context.economicRelationships = relationships;
  context.relationshipScope = 'Outcome levels and deltas use workbook values. Match cases for decision effects. Extrema can use different cases. Sensitivity gives no cause or probability. Scenarios are conditions; untested actions are conditional.';
  return { ...built, versions: { context: sensitivityContextVersion, rules: built.versions.rules, evidence: relationshipVersion }, generationContext: context };
}

export function relationshipContradictions(facts, draft) {
  const evidence = economicRelationships(facts);
  const matched = evidence.matchedScenarioDecisionEffects;
  if (!matched) return [];
  const assertions = [];
  if (matched.counts.worsens > 0) assertions.push(/\b(?:the (?:tested |evaluated )?alternative|the change) (?:is|was) (?:no worse|strictly better) (?:in|across) (?:all|every)\b/gi);
  const worst = evidence.decisionExtremaComparisonAcrossEvaluatedScenarios.leastFavorable.objectiveEffect;
  if (worst !== 'worsens') assertions.push(/\b(?:the (?:tested |evaluated )?alternative|the change) worsens the worst[- ]case (?:outcome|result)\b/gi);
  if (worst !== 'improves') assertions.push(/\b(?:the (?:tested |evaluated )?alternative|the change) improves the worst[- ]case (?:outcome|result)\b/gi);
  return assertions.flatMap((pattern) => [...draft.matchAll(pattern)].filter(({ index }) =>
    !/\b(?:if|whether|verify)\b/i.test(draft.slice(0, index).split(/[.!?;]/).at(-1))).map(([quote]) => quote));
}
