export function suggestedDecision(original, title, format = '') {
  const count = /\b(?:headcount|staff count|(?:additional|number of|count of) (?:machines?|employees?|units))\b/i.test(title);
  const whole = Number.isInteger(original) && count && !/[%$€£¥]/.test(format);
  const half = Math.abs(original) / 2;
  return {
    min: original === 0 ? null : original - half,
    max: original === 0 ? null : original + half,
    value: original, step: whole ? 1 : null,
  };
}

export function decisionValue(decision, value, original) {
  if (!decision.step) return Math.max(decision.min, Math.min(decision.max, value));
  const first = Math.ceil((decision.min - original) / decision.step);
  const last = Math.floor((decision.max - original) / decision.step);
  if (first > last) return null;
  const index = Math.max(first, Math.min(last, Math.round((value - original) / decision.step)));
  return original + index * decision.step;
}

export function updateDecisionRange(decision, min, max, original = decision.value) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) return null;
  const next = { ...decision, min, max };
  const value = decisionValue(next, decision.value, original);
  return value === null ? null : { ...next, value };
}

export function resetDecision(decision, original) {
  if (decision.min === null || decision.max === null) return { ...decision, value: original };
  return { ...decision, value: original, min: Math.min(decision.min, original), max: Math.max(decision.max, original) };
}

export function tradeoffs(original, alternative, direction) {
  const min = alternative.min - original.min, max = alternative.max - original.max;
  return { first: direction === 'min' ? max : min, second: direction === 'min' ? min : max,
    exposure: original.spread === 0 ? alternative.spread - original.spread :
      (alternative.spread - original.spread) / original.spread, exposureIsPercent: original.spread !== 0 };
}
