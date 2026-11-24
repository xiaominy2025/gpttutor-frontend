import { advisorEvidence, checkEvidenceClaims } from './advisor-evidence.mjs';

export function advisorContradictions(facts, draft) {
  const evidence = advisorEvidence(facts, '');
  const audited = checkEvidenceClaims(evidence, draft);
  const contradictions = [...audited.confirmed];
  const alternative = evidence.calculated.userAlternative;
  if (!alternative || !facts.direction) return contradictions;
  for (const [scenario, , change] of alternative.scenarios) {
    if (alternative.scenarios.filter(([name]) => name.toLowerCase() === scenario.toLowerCase()).length !== 1) continue;
    const name = scenario.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const assertion = new RegExp('\\bthe alternative(?: [^.!?]{1,65} and)? (?:performs|fares) (better|worse) in (?:the )?' + name + ' (?:case|scenario)\\b', 'gi');
    for (const [quote, direction] of draft.matchAll(assertion)) {
      if (change === 0 || (direction.toLowerCase() === 'better') !== (change > 0)) contradictions.push(quote);
    }
  }
  return contradictions;
}
