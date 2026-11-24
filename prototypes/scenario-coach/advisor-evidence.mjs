const finite = Number.isFinite;
const clean = (value) => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined));
const round = (value) => Number(value.toPrecision(12));

export const evidenceVersion = 'scenario-evidence-v067';

export function advisorEvidence(facts, businessContext) {
  const { objective, direction, format, outcomes, decision, reference, sensitivity, alternative, exploration } = facts;
  const matches = outcomes.filter(({ scenario }) => scenario === reference);
  const manual = Boolean(alternative && outcomes.every((row) => finite(row.alternative)) &&
    decision.some((item) => finite(item.alternative) && item.alternative !== item.original));
  const finish = (values) => direction === 'min' ? [Math.max(...values), Math.min(...values)]
    : direction === 'max' ? [Math.min(...values), Math.max(...values)] : null;
  const originalRange = finish(outcomes.map(({ original }) => original));
  const altRange = manual && finish(outcomes.map(({ alternative: value }) => value));
  const sign = direction === 'min' ? -1 : 1;
  const probe = !manual && exploration && decision.some(({ variable, original }) =>
    variable === exploration.variable && original === exploration.original && original !== exploration.alternative);
  return {
    calculated: clean({
      objective: clean({ name: objective, preference: direction ?? undefined, format: format || undefined }),
      originalDecision: decision.map(({ variable, original, format }) => clean({ variable, value: original, format: format || undefined })),
      originalScenarios: outcomes.map(({ scenario, original }) => [scenario, original]),
      reference: matches.length === 1 ? [reference, matches[0].original] : undefined,
      userAlternative: manual ? clean({
        source: 'user_selected', decisions: decision.filter((item) => finite(item.alternative))
          .map(({ variable, alternative }) => [variable, alternative]),
        scenarios: outcomes.map(({ scenario, original, alternative: value }) =>
          direction ? [scenario, value, round((value - original) * sign)] : [scenario, value]),
        schema: direction ? '[scenario, outcome, preference-adjusted change vs original]' : '[scenario, outcome]',
        worstChange: altRange ? round((altRange[0] - originalRange[0]) * sign) : undefined,
        bestChange: altRange ? round((altRange[1] - originalRange[1]) * sign) : undefined,
      }) : undefined,
      automaticProbe: probe ? { source: 'automatic_screen', ...exploration } : undefined,
      sensitivity: sensitivity ? clean({ variable: sensitivity.variable, range: sensitivity.range,
        inputFormat: sensitivity.inputFormat || undefined, outcomeSpread: sensitivity.spread,
        nextSpread: sensitivity.nextSpread, flat: sensitivity.flat ?? undefined,
        breakEvenAtBaseline: facts.zeroIsMeaningful && sensitivity.crossings.length ? sensitivity.crossings : undefined,
      }) : undefined,
      referenceExposure: matches.length === 1 && originalRange ? {
        downside: round((matches[0].original - originalRange[0]) * sign),
        upside: round((originalRange[1] - matches[0].original) * sign),
      } : undefined,
    }),
    businessContext,
    limits: 'Options suggested in advice are untested. A sensitivity spread supplies neither slope nor cause. Absent comparisons are unavailable.',
  };
}

export function checkEvidenceClaims(evidence, draft) {
  const { calculated } = evidence;
  const numbers = new Set();
  const add = (n) => {
    for (const value of [n, -n, Math.abs(n), Math.round(n), Math.abs(n) / 1000, Math.abs(n) / 1e6,
      ...(Math.abs(n) <= 1 ? [n * 100] : [])]) {
      numbers.add(round(value));
      numbers.add(Number(value.toFixed(1)));
      numbers.add(Number(value.toFixed(2)));
    }
  };
  function read(value) {
    if (finite(value)) add(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(read);
  }
  read(calculated);
  if (calculated.referenceExposure?.upside > 0) add(calculated.referenceExposure.downside / calculated.referenceExposure.upside);
  const mentions = [...draft.matchAll(/(?<![\p{L}\d])[-−]?\d+(?:,\d{3})*(?:\.\d+)?/gu)]
    .map(([value]) => Number(value.replaceAll(',', '').replace('−', '-')));
  const unmatched = mentions.filter((n) => !numbers.has(round(n)));
  const probeClaim = /\b(?:the|a)\s+(?:tested|screened|evaluated|modelled|modeled)\s+(?:\w+[- ]?){0,2}\bprobe\b/i.test(draft);
  const confirmed = !calculated.automaticProbe && probeClaim ? ['Explicit claim of an absent evaluated probe'] : [];
  const scopeReview = [];
  const names = new Set(calculated.originalScenarios.map(([name]) => name.toLowerCase()));
  for (const [, name] of draft.matchAll(/\bscenario\s+["“]([^"”]+)["”]/gi)) {
    if (!names.has(name.toLowerCase())) scopeReview.push({ scenario: name, issue: 'Named scenario not supplied' });
  }
  const comparison = calculated.userAlternative ?? calculated.automaticProbe;
  if (comparison) {
    const deltaPattern = /\b(worst|least favorable|best|most favorable)\s+(?:case|outcome)\s+(improves|worsens)\s+by\s+[$€£]?([\d,]+(?:\.\d+)?)(?:\s*(million|thousand|[km])(?![a-z]))?/gi;
    for (const [quote, scope, verb, amount, unit] of draft.matchAll(deltaPattern)) {
      const worst = /^(?:worst|least)/i.test(scope);
      const expected = worst ? comparison.worstChange ?? comparison.improvement : comparison.bestChange;
      const scale = /^(?:m|million)$/i.test(unit ?? '') ? 1e6 : /^(?:k|thousand)$/i.test(unit ?? '') ? 1e3 : 1;
      const parsed = Number(amount.replaceAll(',', ''));
      const observed = parsed * scale * (/^worsens$/i.test(verb) ? -1 : 1);
      const decimals = amount.split('.')[1]?.length ?? 0;
      if (finite(expected) && finite(observed) && Math.abs(expected - observed) > scale * 10 ** -decimals / 2 + 1e-8) {
        scopeReview.push({ quote, expected, observed, source: comparison.source });
      }
    }
  }
  if (calculated.userAlternative) {
    const scenarioPattern = /\b(improves|worsens|worse)\b[^.!?]{0,32}?\bby\s+[$€£]?([\d,]+(?:\.\d+)?)(?:\s*(million|thousand|[km])(?![a-z]))?\s+(?:in|under)\s+(?:the\s+)?([\w -]+?)\s+(?:scenario|case)\b/gi;
    for (const [quote, verb, amount, unit, name] of draft.matchAll(scenarioPattern)) {
      const matches = calculated.userAlternative.scenarios.filter(([scenario]) => scenario.toLowerCase() === name.toLowerCase());
      const expected = matches.length === 1 ? matches[0][2] : undefined;
      const scale = /^(?:m|million)$/i.test(unit ?? '') ? 1e6 : /^(?:k|thousand)$/i.test(unit ?? '') ? 1e3 : 1;
      const observed = Number(amount.replaceAll(',', '')) * scale * (/^improves$/i.test(verb) ? 1 : -1);
      const decimals = amount.split('.')[1]?.length ?? 0;
      if (finite(expected) && Math.abs(expected - observed) > scale * 10 ** -decimals / 2 + 1e-8) {
        scopeReview.push({ quote, expected, observed, source: 'user_selected' });
      }
    }
  }
  return { confirmed, unmatchedNumerals: [...new Set(unmatched)], scopeReview };
}
