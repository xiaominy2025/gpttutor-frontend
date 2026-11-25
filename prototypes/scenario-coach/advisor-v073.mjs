import { buildAdvisorContext } from './advisor-context.mjs';
import { economicRelationships, relationshipVersion } from './advisor-v071.mjs';

export const minimalContextVersion = 'scenario-advisor-context-v073-minimal';
export const minimalEvidenceVersion = relationshipVersion + '-selected';

export function buildMinimalContext(insights, options) {
  const built = buildAdvisorContext(insights, options);
  const { generationContext: context, validationFacts } = built;
  const { originalExposure, uncertainty, evaluatedAlternative } = context.discoverInsights;
  const relationships = economicRelationships(validationFacts);
  const exposure = relationships.originalScenarioExposureRelativeToReference;
  const matched = relationships.matchedScenarioDecisionEffects;
  const extrema = relationships.decisionExtremaComparisonAcrossEvaluatedScenarios;
  const conclusions = [];
  if (exposure) conclusions.push({
    originalExposureRelativeTo: exposure.scenario, balance: originalExposure.balance,
    ...(originalExposure.largerAtLeastTwiceSmaller && { materialAsymmetry: true }),
    ...(originalExposure.evaluatedIncrementalLoss && { anEvaluatedOutcomeIsBelowZero: true }),
  });
  if (uncertainty.influential?.length) conclusions.push({
    consequentialUncertainties: uncertainty.influential, selection: uncertainty.status,
    scope: uncertainty.scope,
    ...(uncertainty.approximateBreakEven?.values.length === 1 && { approximateBaselineBreakEven: uncertainty.approximateBreakEven }),
  });
  if (matched) {
    const { counts } = matched;
    const relation = matched.alternativeNoWorseAndSometimesBetter ? 'alternative no worse across evaluated cases and better in at least one'
      : matched.originalNoWorseAndSometimesBetter ? 'original no worse across evaluated cases and better in at least one'
      : counts.unchanged === validationFacts.outcomes.length ? 'equal across evaluated cases' : 'mixed across evaluated cases';
    conclusions.push({
      sameScenarioComparison: relation,
      ...(counts.improves && counts.worsens && {
        mostImprovedCase: matched.largestImprovement.scenario, mostWorsenedCase: matched.largestDeterioration.scenario,
      }),
      decisionExtremaAcrossCases: {
        leastFavorable: extrema.leastFavorable.objectiveEffect, mostFavorable: extrema.mostFavorable.objectiveEffect,
      },
      ...(evaluatedAlternative.sampledSensitivity && { sampledSensitivity: evaluatedAlternative.sampledSensitivity }),
    });
  } else if (evaluatedAlternative.source === 'automatic_screen') {
    conclusions.push({ automaticScreenExtrema: {
      leastFavorable: evaluatedAlternative.leastFavorableOutcome,
      mostFavorable: evaluatedAlternative.mostFavorableOutcome,
    } });
  }
  return {
    validationFacts,
    generationContext: {
      objective: context.objective,
      controllableDecisions: context.controllableDecisions,
      evaluatedAlternative: {
        source: evaluatedAlternative.source, scope: evaluatedAlternative.scope,
        decisions: evaluatedAlternative.decisions ?? (evaluatedAlternative.decision && [evaluatedAlternative.decision]),
      },
      ...(context.businessContext && { userSuppliedBusinessContext: context.businessContext }),
      conclusions,
      interpretation: 'Scenarios are conditions. Untested actions are conditional. Sensitivity ranks attention within the sampled range.',
    },
  };
}
