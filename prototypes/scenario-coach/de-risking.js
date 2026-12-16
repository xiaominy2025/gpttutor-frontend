export function suggestedDecision(original, title, format = '', bounds) {
  const count = /\b(?:headcount|staff count|(?:additional|number of|count of) (?:machines?|employees?|units))\b/i.test(title);
  const wholeFormat = /^(?:#,##)?0$/.test(format?.split(';')[0].trim());
  const whole = Number.isInteger(original) && (count || wholeFormat) && !/[%$€£¥]/.test(format);
  const half = Math.abs(original) / 2;
  const fallback = {
    min: original === 0 ? null : original - half,
    max: original === 0 ? null : original + half,
    value: original, step: whole ? 1 : null,
  };
  return updateDecisionRange(fallback, bounds?.min, bounds?.max, original) ?? fallback;
}

export function decisionIncrement(decision) {
  if (decision.step) return decision.step;
  const target = decision.max / 50 - decision.min / 50;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const scaled = target / magnitude;
  const interval = scaled < 1.5 ? 1 : scaled < 3.5 ? 2 : scaled < 7.5 ? 5 : 10;
  return magnitude ? magnitude * interval : target;
}

export function decisionTicks(decision, original) {
  const { min, max, step } = decision;
  if (min === null || max === null) return [];
  const stride = step ?? decisionIncrement(decision) * 5;
  if (!(stride > 0)) return [];
  const origin = step ? original : 0;
  const first = Math.ceil((min - origin) / stride);
  const last = Math.floor((max - origin) / stride);
  const skip = Math.max(1, Math.ceil((last - first) / 10));
  return Array.from({ length: Math.max(0, 1 + Math.floor((last - first) / skip)) },
    (_, i) => origin + (first + i * skip) * stride);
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

export function evaluateAlternativeScenarios(analysis, overrides) {
  return analysis.scenarios.map(({ title, values }) => {
    try { return analysis.evaluate(values, analysis.alternatives[0], overrides).values[0]; }
    catch (error) { throw Error(title + ': ' + error.message); }
  });
}
export function comparisonAxis(min, max) {
  const low = Math.min(0, min), high = Math.max(0, max);
  if (low === high) return { domain: [0, 1], ticks: [0, .25, .5, .75, 1] };
  const pad = (high - low) * .075;
  const domain = [low < 0 ? low - pad : 0, high > 0 ? high + pad : 0];
  const target = (domain[1] - domain[0]) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 2.5, 5, 10].find((interval) => interval * magnitude >= target) * magnitude;
  const ticks = [];
  for (let i = Math.ceil(domain[0] / step); i <= Math.floor(domain[1] / step); i++) ticks.push(i * step);
  return { domain, ticks };
}

export function dialFraction(x, y) {
  return Math.max(0, Math.min(1, 1 - Math.atan2(Math.max(0, -y), x) / Math.PI));
}
