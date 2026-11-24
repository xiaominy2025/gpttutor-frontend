import { compactValue, exactValue, matchReferenceScenario, performanceDirection, zeroCrossings } from './analytical-display.js';
import { incrementalProfit, sensitivitySampler } from './current-sensitivity.js';
import { evaluateAlternativeScenarios } from './de-risking.js';

export const questions = [
  'How does my decision perform under uncertainty?',
  'Which uncertainties deserve the most attention?',
  'How could an alternative decision change the outcome?',
];

function flatRegion(curve) {
  const { points, spread } = curve;
  const range = points.at(-1).x - points[0].x;
  if (range <= 0 || spread <= 1e-8) return null;
  const tolerance = Math.max(1e-8, spread * 1e-9);
  let start = points[0], longest = null;
  for (const [index, point] of points.entries()) {
    if (Math.abs(point.y - start.y) > tolerance) {
      const end = points[index - 1];
      if (end.x - start.x >= range * .2 && (!longest || end.x - start.x > longest[1] - longest[0])) {
        longest = [start.x, end.x];
      }
      start = point;
    }
  }
  const end = points.at(-1).x;
  return end - start.x >= range * .2 && (!longest || end - start.x > longest[1] - longest[0])
    ? [start.x, end] : longest;
}

export function buildInsights(analysis, staticResult, decisions, inspect) {
  const measure = analysis.measures[0];
  const format = inspect(measure.cells[0])?.format ?? '';
  const objective = measure.title;
  const direction = performanceDirection(objective, analysis.direction);
  const usesZero = incrementalProfit(objective);
  const scenarioReference = matchReferenceScenario(analysis.scenarios, analysis.confirmedInputs);
  const outcomes = analysis.rows.map(({ scenario, entries }) => ({ scenario: scenario.title, original: entries[0].values[0] }));
  const ordered = [...outcomes].sort((a, b) => a.original - b.original);
  const low = ordered[0], high = ordered.at(-1);
  const worst = direction === 'min' ? high : low;
  const best = direction === 'min' ? low : high;
  const display = (value) => compactValue(value, format);
  const exact = (...values) => values.map((value) => exactValue(value, format)).join(' / ');
  const scenarioFindings = [];
  if (scenarioReference !== null) {
    const { scenario, original } = outcomes[scenarioReference];
    scenarioFindings.push({ text: `At the confirmed assumptions, ${scenario} produces ${display(original)} in ${objective}.`, exact: exact(original) });
  }
  scenarioFindings.push({
    text: low.original === high.original ? `All evaluated scenarios produce ${display(low.original)} in ${objective}.`
      : direction ? `The least favorable result is ${display(worst.original)} in ${worst.scenario}. The most favorable is ${display(best.original)} in ${best.scenario}.`
        : `${objective} ranges from ${display(low.original)} in ${low.scenario} to ${display(high.original)} in ${high.scenario}.`,
    exact: exact(low.original, high.original),
  });
  const negative = usesZero ? outcomes.filter(({ original }) => original < 0) : [];
  if (negative.length) scenarioFindings.push({
    text: `${objective} is negative in ${negative.length} of the ${outcomes.length} evaluated scenarios.`,
  });

  const sensitivityFindings = [];
  const [critical, runnerUp] = staticResult?.curves ?? [];
  let sensitivity = null;
  if (critical?.spread > Math.max(1e-8, Math.abs(critical.max) * 1e-12)) {
    const { variable, points, spread } = critical;
    const inputFormat = inspect(variable.input)?.format ?? '';
    const input = (value) => compactValue(value, inputFormat);
    const inputExact = (...values) => values.map((value) => exactValue(value, inputFormat)).join(' / ');
    const range = [points[0].x, points.at(-1).x];
    const crossings = usesZero ? zeroCrossings(points) : [];
    const flat = flatRegion(critical);
    const dominant = runnerUp?.spread > 0 ? spread >= runnerUp.spread * 2 : null;
    sensitivity = { variable: variable.title, inputFormat, range, spread, nextSpread: runnerUp?.spread,
      ...(dominant !== null && { dominant }), crossings: crossings.slice(0, 6), flat };
    sensitivityFindings.push({
      text: `${variable.title} has the largest sampled effect at the confirmed baseline. It moves ${objective} by ${display(spread)} across ${input(range[0])} to ${input(range[1])}.` +
        (dominant ? ` That is at least twice the next-largest sampled effect, ${display(runnerUp.spread)}.` : ''),
      exact: [inputExact(...range), exact(spread)].join(' · '),
    });
    if (crossings.length) sensitivityFindings.push({
      text: `${objective} crosses zero near ${crossings.map(input).join(', ')} for ${variable.title}, with other inputs held at their confirmed values.`,
      exact: inputExact(...crossings),
    });
    if (flat) sensitivityFindings.push({
      text: `The sampled result is nearly flat from ${input(flat[0])} to ${input(flat[1])}. The curve alone does not explain why.`, exact: inputExact(...flat),
    });
  } else sensitivityFindings.push({ text: critical ? 'The sampled uncertainty ranges show no material movement in the primary objective.'
    : 'A validated baseline sensitivity ranking is unavailable for this model.' });

  const originalDecision = analysis.alternatives[0].values;
  const overrides = Object.fromEntries(analysis.inputs.flatMap(({ key }) =>
    decisions[key]?.value !== undefined && decisions[key].value !== originalDecision[key] ? [[key, decisions[key].value]] : []));
  const decision = analysis.inputs.map(({ key, title, input }) => ({
    variable: title, original: originalDecision[key], ...Object.hasOwn(overrides, key) && { alternative: overrides[key] },
    format: inspect(input)?.format ?? '',
  }));
  let alternative = null;
  const alternativeFindings = [];
  if (Object.keys(overrides).length) {
    try {
      const values = evaluateAlternativeScenarios(analysis, overrides);
      outcomes.forEach((row, i) => { row.alternative = values[i]; });
      const lower = Math.min(...values), upper = Math.max(...values);
      alternative = { range: [lower, upper] };
      if (direction) {
        const [altWorst, altBest] = direction === 'max' ? [lower, upper] : [upper, lower];
        alternativeFindings.push({
          text: `The least favorable evaluated outcome changes from ${display(worst.original)} to ${display(altWorst)}. The most favorable changes from ${display(best.original)} to ${display(altBest)}.`,
          exact: exact(worst.original, altWorst, best.original, altBest),
        });
      } else alternativeFindings.push({ text: `The alternative’s evaluated outcomes span ${display(lower)} to ${display(upper)}.`, exact: exact(lower, upper) });
      if (sensitivity) {
        try {
          const curve = sensitivitySampler(analysis, overrides).sample(critical.variable, analysis.confirmedInputs);
          alternative = { ...alternative, spread: curve.spread, crossings: usesZero ? zeroCrossings(curve.points).slice(0, 6) : [] };
          alternativeFindings.push({ text: `The sampled change in ${objective} across ${critical.variable.title} moves from ${display(critical.spread)} to ${display(curve.spread)}.`,
            exact: exact(critical.spread, curve.spread) });
        } catch { /* The complete-scenario comparison remains available. */ }
      }
    } catch {
      alternativeFindings.push({ text: 'The current alternative could not be evaluated across the complete scenarios. Adjust it in De-risking Analysis.' });
    }
  }
  if (!alternativeFindings.length) alternativeFindings.push({ text: 'No distinct alternative has been evaluated. De-risking Analysis is optional and can help when a material uncertainty could change the decision.' });

  return {
    findings: [scenarioFindings, sensitivityFindings, alternativeFindings],
    facts: {
      objective, format, direction, zeroIsMeaningful: usesZero, reference: scenarioReference === null ? null : outcomes[scenarioReference].scenario,
      outcomes, decision: decision.map((item) => alternative ? item : { variable: item.variable, original: item.original, format: item.format }),
      sensitivity, alternative,
    },
  };
}
