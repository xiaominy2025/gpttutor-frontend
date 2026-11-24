import { advisorEvidence, checkEvidenceClaims } from './advisor-evidence.mjs';

export function advisorContradictions(facts, draft, businessContext = '') {
  const evidence = advisorEvidence(facts, '');
  const audited = checkEvidenceClaims(evidence, draft);
  const contradictions = [...audited.confirmed];
  for (const { scenario } of facts.outcomes) {
    if (!scenario || facts.decision.some(({ variable }) => variable.toLowerCase() === scenario.toLowerCase())) continue;
    const name = scenario.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp('\\b(?:choos(?:e|ing)|select(?:ing)?|switch(?:ing)? to) (?:the )?' + name +
      '(?: (?:case|scenario))? (?:as (?:the|an?) (?:controllable |management )?(?:decision|choice|alternative)|only if[^.!?]{0,180}\\b(?:available|feasible) (?:decision|choice|option))\\b', 'gi');
    contradictions.push(...Array.from(draft.matchAll(pattern), ([quote]) => quote));
  }
  if (facts.decision.some(({ variable, format }) => /warranty (?:term|length|duration)/i.test(variable) && !format) &&
    !/\b(?:days?|weeks?|months?|years?)\b/i.test(businessContext)) {
    const units = /\b(?:original|alternative|selected|tested|evaluated|current) (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[- ](?:day|week|month|year) warranty\b/gi;
    contradictions.push(...Array.from(draft.matchAll(units), ([quote]) => quote));
  }
  const shares = facts.decision.filter(({ variable }) => /\bshare\b/i.test(variable));
  if (shares.length === 1 && !shares[0].format && !/%|\bpercent(?:age)?\b/i.test(businessContext)) {
    const statedShare = /\b(?:original|alternative|selected|tested|evaluated|current) (\d+(?:\.\d+)?)\s*(?:%|percent) (?:[\w-]+ ){0,3}share\b/gi;
    const values = [shares[0].original, shares[0].alternative];
    for (const [quote, amount] of draft.matchAll(statedShare)) {
      if (values.includes(Number(amount))) contradictions.push(quote);
    }
  }
  const exposure = evidence.calculated.referenceExposure;
  if (exposure) {
    const order = /\b(?:original|stated|reported|reference)\b[^.!?]{0,85}?\b(downside|upside)(?: exposure)? (?:is |was )?(exceeds|greater than|larger than|less than|smaller than) (?:its |the )?(downside|upside)\b/gi;
    for (const { 0: quote, 1: left, 2: comparison, 3: right, index } of draft.matchAll(order)) {
      const before = draft.slice(0, index).split(/[.!?;]/).at(-1);
      if (/\b(?:if|whether)\b/i.test(before)) continue;
      const a = left.toLowerCase(), b = right.toLowerCase();
      if (a === b) continue;
      const greater = /^(exceeds|greater|larger)/i.test(comparison);
      if (greater ? exposure[a] <= exposure[b] : exposure[a] >= exposure[b]) contradictions.push(quote);
    }
  }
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
  for (const { quote, expected, observed, source } of audited.scopeReview) {
    if (source === 'user_selected' && /^\s*(?:improves|worsens|worse)\b/i.test(quote ?? '') &&
      Number.isFinite(expected) && Number.isFinite(observed) && Math.sign(expected) !== Math.sign(observed)) {
      const offset = draft.indexOf(quote);
      const prefix = draft.slice(Math.max(0, offset - 80), offset);
      if (/\bthe alternative\b[^.!?;]*$/i.test(prefix)) contradictions.push(quote);
    }
  }
  return contradictions;
}
