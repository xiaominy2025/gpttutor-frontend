import { buildSensitivityContext, economicRelationships, relationshipContradictions, sensitivityPrompt } from './advisor-v071.mjs';

export const timingContextVersion = 'scenario-advisor-context-v072';
export const timingEvidenceVersion = 'scenario-economic-relationships-v2';
export const timingPromptVersion = 'scenario-management-v072-timing';
export const timingPrompt = sensitivityPrompt.replace(
  'Prioritize the information check most likely to change the decision, or favor execution when more analysis adds little. A baseline boundary can inform reassessment. Respect irreversible commitments and keep dominance scoped to evaluated cases.',
  'Discuss the most useful check before commitment, including the cost of waiting where relevant. Link later signals to still-adjustable decisions or contingencies. Treat timing, observation and reversibility as unknown unless supplied. Use break-even for reassessment, not as an action rule. Scope dominance to evaluated cases. Use only numbers that add insight.',
);

const signed = (value) => Number(value.toPrecision(12));

export function buildTimingContext(insights, options) {
  const built = buildSensitivityContext(insights, options);
  const { generationContext: context, validationFacts: facts } = built;
  const exposure = context.economicRelationships.originalScenarioExposureRelativeToReference;
  if (exposure) {
    const { leastFavorable, mostFavorable } = economicRelationships(facts).originalAbsoluteOutcomes;
    exposure.downside = [leastFavorable.scenario, signed(leastFavorable.value - exposure.referenceOutcome)];
    exposure.upside = [mostFavorable.scenario, signed(mostFavorable.value - exposure.referenceOutcome)];
    exposure.columns = ['case', 'outcome minus reference'];
  }
  if (context.businessContext) {
    context.userSuppliedConstraintsAndObjectives = context.businessContext;
    delete context.businessContext;
  }
  return { ...built, versions: { ...built.versions, context: timingContextVersion, evidence: timingEvidenceVersion } };
}

const directionOf = (term) => /above|higher|over/i.test(term) ? 1 : -1;
const valueOf = (number) => Number(number.replaceAll(',', ''));
const amount = '([0-9]+(?:,[0-9]{3})*(?:\\.[0-9]+)?)';
const side = '(above|below|higher than|lower than|over|under)';
const paired = new RegExp(amount + ' ' + side + '(?: [^,;]{0,50}?)?\\s*(?:,? (?:versus|vs\\.?|and)) ' + amount + ' ' + side, 'gi');
const scoped = new RegExp('\\b(downside|upside)(?: exposure)? (?:is|was|of) (?:[$€£¥])?' + amount + ' ' + side + '\\b', 'gi');
const near = (a, b) => Math.abs(a - b) <= Math.max(1e-8, Math.abs(b) * 1e-10);

export function timingContradictions(facts, draft) {
  const contradictions = relationshipContradictions(facts, draft);
  const exposure = economicRelationships(facts).originalScenarioExposureRelativeToReference;
  const hasBaselineBreakEven = facts.zeroIsMeaningful && facts.sensitivity?.crossings.length > 0;
  if (!hasBaselineBreakEven) {
    const claimedBoundary = /\bthe (?:(?:reported|calculated|baseline|estimated|model(?:ed|led)) )?break[- ]even (?:point|threshold|level|boundary)(?=\s+(?:is|was|of|at|can help|provides|marks)\b)/gi;
    for (const match of draft.matchAll(claimedBoundary)) {
      const prefix = draft.slice(0, match.index).split(/[.!?;\n]/).at(-1);
      if (!/\b(?:if|whether|check|estimate|calculate|find|determine|identify|without)\b/i.test(prefix)) contradictions.push(match[0]);
    }
  }
  if (!exposure) return [...new Set(contradictions)];
  const expectedDown = facts.direction === 'min' ? 1 : -1;
  for (const clause of draft.split(/(?<=[.!?])\s+|[\n;]/)) {
    if (!/\b(?:reference|baseline)\b/i.test(clause) || /\b(?:if|whether|could|might)\b/i.test(clause)) continue;
    for (const [quote, first, dir1, second, dir2] of clause.matchAll(paired)) {
      const a = valueOf(first), b = valueOf(second);
      if (exposure.downside > 0 && exposure.upside > 0 && !near(exposure.downside, exposure.upside)) {
        const downFirst = near(a, exposure.downside) && near(b, exposure.upside);
        const upFirst = near(a, exposure.upside) && near(b, exposure.downside);
        if (downFirst || upFirst) {
          const expected = downFirst ? expectedDown : -expectedDown;
          if (directionOf(dir1) !== expected || directionOf(dir2) === expected) contradictions.push(quote);
        }
      }
    }
    for (const [quote, exposureName, magnitude, direction] of clause.matchAll(scoped)) {
      const key = exposureName.toLowerCase();
      if (exposure[key] > 0 && near(valueOf(magnitude), exposure[key]) &&
          directionOf(direction) !== (key === 'downside' ? expectedDown : -expectedDown)) contradictions.push(quote);
    }
  }
  return [...new Set(contradictions)];
}
