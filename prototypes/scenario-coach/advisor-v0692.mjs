import { directionEvidence } from './advisor-direction-evidence.mjs';
import { editorialSystem } from './advisor-v069.mjs';

export const evidenceVersion692 = 'scenario-evidence-v0692';
export const prompts692 = {
  grounding: editorialSystem.replace('100–160', '120–180') + '\n\nUse the stated per-case objective effect and the explicitly scoped original reference exposure. A blank or unspecified unit is unknown: omit the unit, and omit the number too unless it changes the advice. Keep the evaluated choices distinct from management possibilities. When an idea goes beyond the comparison, qualify it once in the sentence where it matters and move on.',
};
prompts692.adaptive = prompts692.grounding + '\n\nMake the revisit decision concrete: name a signal management can actually observe, explain what it would tell them about the objective or constraint, and say what decision they could change. Where the signal has no demonstrated direction, use it to test the choice rather than to trigger it. Consider what caution could cost a growth-oriented firm. If a commitment is indivisible, resolve the important uncertainty before signing; if better information would not change the choice, proceed without additional study. Use only the consideration that fits the case.';

export function evidence692(facts, context) {
  const evidence = directionEvidence(facts, context);
  const { calculated } = evidence;
  calculated.objective.format ??= 'unspecified';
  for (const decision of calculated.originalDecision) decision.format ??= 'unspecified';
  if (calculated.automaticProbe) calculated.automaticProbe.format ||= 'unspecified';
  if (calculated.referenceExposure) {
    const exposure = calculated.referenceExposure;
    exposure.scope = 'original decision relative to its reference outcome';
    exposure.larger = exposure.downside === exposure.upside ? 'equal' : exposure.downside > exposure.upside ? 'downside' : 'upside';
  }
  return evidence;
}
