const number = (value) => typeof value === 'number' && Number.isFinite(value);
const label = (value, max = 100) => typeof value === 'string' && value.length <= max;
const optional = (value, validate) => value === undefined || validate(value);
const list = (value, max, item) => Array.isArray(value) && value.length <= max && value.every(item);
const pair = (value) => list(value, 2, number) && value.length === 2;
const shape = (value, fields) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).every((key) => Object.hasOwn(fields, key)) &&
  Object.entries(fields).every(([key, validate]) => validate(value[key]));

export function validAdvisorRequest(value) {
  return shape(value, { businessContext: (text) => label(text, 600),
    selection: (item) => optional(item, (v) => shape(v, {
      sensitivity: (status) => ['ranked', 'no_material_sampled_movement', 'unavailable'].includes(status),
      nextUncertainty: (name) => name === null || label(name),
      alternative: (status) => ['user_selected', 'automatic_screen', 'evaluation_unavailable', 'none'].includes(status),
    })),
    facts: (facts) => shape(facts, {
    objective: label, format: label, direction: (v) => [null, 'min', 'max'].includes(v),
    zeroIsMeaningful: (v) => typeof v === 'boolean', reference: (v) => v === null || label(v),
    outcomes: (v) => list(v, 20, (row) => shape(row, { scenario: label, original: number,
      alternative: (n) => optional(n, number) })) && v.length > 0,
    decision: (v) => list(v, 12, (item) => shape(item, { variable: label, original: number, format: label,
      alternative: (n) => optional(n, number) })),
    sensitivity: (v) => v === null || shape(v, { variable: label, inputFormat: label, range: pair, spread: number,
      nextSpread: (n) => optional(n, number), dominant: (n) => optional(n, (v) => typeof v === 'boolean'), crossings: (n) => list(n, 6, number),
      flat: (n) => n === null || pair(n) }),
    alternative: (v) => v === null || shape(v, { range: pair, spread: (n) => optional(n, number),
      crossings: (n) => optional(n, (x) => list(x, 6, number)) }),
    exposure: (v) => v == null || shape(v, { downside: number, upside: number }),
    exploration: (v) => v == null || shape(v, { variable: label, format: label, original: number, alternative: number,
      improvement: number, bestChange: number, testedWorst: number, testedBest: number }),
  }) });
}

export function validNarrative(value) {
  if (typeof value !== 'string' || value.length > 2400) return false;
  const words = value.trim().split(/\s+/).length;
  return words >= 70 && words <= 300 && !/<\/?(?:script|iframe)\b/i.test(value);
}
