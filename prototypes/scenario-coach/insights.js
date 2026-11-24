import { compactValue, exactValue, matchReferenceScenario, performanceDirection, zeroCrossings } from './analytical-display.js';
import { incrementalProfit, sensitivitySampler } from './current-sensitivity.js';
import { decisionValue, evaluateAlternativeScenarios } from './de-risking.js';

export const questions = [
  'How does my decision perform under uncertainty?',
  'Which uncertainties deserve the most attention?',
  'How could I de-risk my decision?',
];

function targetedComparison(analysis, decisions, direction, worst, best, tolerance, inspect) {
  const sign = direction === 'max' ? 1 : -1;
  let evidence = null;
  for (const { key, title, input } of analysis.inputs.slice(0, 2)) {
    const bounds = decisions[key];
    const original = analysis.alternatives[0].values[key];
    if (![bounds?.min, bounds?.max, original].every(Number.isFinite)) continue;
    const candidates = new Set([bounds.min, bounds.max].map((value) => decisionValue(bounds, value, original)));
    for (const alternative of candidates) {
      if (!Number.isFinite(alternative) || alternative === original) continue;
      let results;
      try { results = evaluateAlternativeScenarios(analysis, { [key]: alternative }); }
      catch { continue; }
      const [testedWorst, testedBest] = direction === 'max'
        ? [Math.min(...results), Math.max(...results)] : [Math.max(...results), Math.min(...results)];
      const improvement = (testedWorst - worst) * sign;
      const bestChange = (testedBest - best) * sign;
      if (improvement <= tolerance || (evidence && (improvement < evidence.improvement - tolerance ||
          Math.abs(improvement - evidence.improvement) <= tolerance && bestChange <= evidence.bestChange))) continue;
      evidence = { variable: title, original, alternative, format: inspect(input)?.format ?? '',
        improvement, bestChange, testedWorst, testedBest };
    }
  }
  return evidence;
}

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
  const tolerance = Math.max(1e-8, Math.max(Math.abs(low.original), Math.abs(high.original)) * 1e-12);
  const referenceValue = scenarioReference === null ? null : outcomes[scenarioReference].original;
  const exposure = direction && referenceValue !== null ? {
    downside: Math.abs(referenceValue - worst.original), upside: Math.abs(best.original - referenceValue),
  } : null;
  if (scenarioReference !== null) {
    const { scenario, original } = outcomes[scenarioReference];
    scenarioFindings.push({ text: `${scenario} is the reference case, with ${display(original)} in ${objective}.`, exact: exact(original) });
  }
  if (exposure && (exposure.downside > tolerance || exposure.upside > tolerance)) {
    const { downside, upside } = exposure;
    const ratio = upside > tolerance && downside / upside >= 2 ? downside / upside : null;
    scenarioFindings.push({
      text: `Relative to the reference, ${worst.scenario === best.scenario ? 'downside' : 'downside in ' + worst.scenario} is ${display(downside)} and ${'additional upside in ' + best.scenario} is ${display(upside)}.` +
        (ratio ? ` The downside is about ${ratio.toLocaleString('en-US', { maximumFractionDigits: 1 })} times the additional upside.`
          : downside > tolerance && upside <= tolerance ? ' None of the evaluated cases improves on the reference.' : ''),
      exact: exact(downside, upside),
    });
  } else scenarioFindings.push({
    text: low.original === high.original ? `All evaluated scenarios produce ${display(low.original)} in ${objective}.`
      : direction ? `The least favorable result is ${display(worst.original)} in ${worst.scenario}. The most favorable is ${display(best.original)} in ${best.scenario}.`
        : `${objective} ranges from ${display(low.original)} in ${low.scenario} to ${display(high.original)} in ${high.scenario}.`,
    exact: exact(low.original, high.original),
  });
  if (usesZero && direction === 'max') scenarioFindings.push({
    text: low.original < 0 ? `${low.scenario} produces an incremental loss of ${display(Math.abs(low.original))}.`
      : 'The evaluated scenarios all meet or exceed break-even.', exact: exact(low.original),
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
    const relativeImpact = runnerUp?.spread > 0 ? spread / runnerUp.spread : null;
    sensitivityFindings.push({
      text: `${variable.title} is the most influential uncertainty across the ranges evaluated.` +
        (relativeImpact && Number.isFinite(relativeImpact) && relativeImpact >= 1.1
          ? ` Its impact on ${objective} is about ${relativeImpact.toLocaleString('en-US', { maximumFractionDigits: 1 })} times that of ${runnerUp.variable.title}, the next-ranked variable.`
          : ` It changes ${objective} by ${display(spread)} over the range evaluated.`),
      exact: [inputExact(...range), exact(spread)].join(' · '),
    });
    if (crossings.length) sensitivityFindings.push({
      text: `Break-even ${variable.title.toLowerCase()} is approximately ${crossings.map(input).join(', ')} within the range evaluated, holding other assumptions at baseline.`,
      exact: inputExact(...crossings),
    });
    if (flat) sensitivityFindings.push({
      text: `Changes in ${variable.title.toLowerCase()} from ${input(flat[0])} to ${input(flat[1])} have little effect on ${objective}.`, exact: inputExact(...flat),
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
  let exploration = null;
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
  if (!alternativeFindings.length && direction && exposure &&
    exposure.downside > Math.max(tolerance, .1 * Math.max(Math.abs(referenceValue), high.original - low.original))) {
    exploration = targetedComparison(analysis, decisions, direction, worst.original, best.original, tolerance, inspect);
    if (exploration) {
      const formatDecision = (value) => compactValue(value, exploration.format, Number.isInteger(value) ? 'integer' : 'continuous');
      const change = exploration.bestChange < -tolerance ? `gives up ${display(-exploration.bestChange)} in the most favorable outcome`
        : exploration.bestChange > tolerance ? `improves the most favorable outcome by ${display(exploration.bestChange)}`
          : 'leaves the most favorable outcome unchanged';
      alternativeFindings.push({
        text: `Changing ${exploration.variable} from ${formatDecision(exploration.original)} to ${formatDecision(exploration.alternative)} improves the least favorable outcome by ${display(exploration.improvement)} and ${change} across the same scenarios. Explore this trade-off in De-risking Analysis.`,
        exact: exact(worst.original, exploration.testedWorst, best.original, exploration.testedBest),
      });
    }
  }
  if (!alternativeFindings.length) alternativeFindings.push({ text: 'Use De-risking Analysis to compare specific commitments if the scenario trade-offs warrant a closer look.' });

  return {
    findings: [scenarioFindings, sensitivityFindings, alternativeFindings],
    selection: {
      sensitivity: sensitivity ? 'ranked' : critical ? 'no_material_sampled_movement' : 'unavailable',
      nextUncertainty: sensitivity && runnerUp?.spread > 0 ? runnerUp.variable.title : null,
      alternative: alternative ? 'user_selected' : exploration ? 'automatic_screen'
        : Object.keys(overrides).length ? 'evaluation_unavailable' : 'none',
    },
    facts: {
      objective, format, direction, zeroIsMeaningful: usesZero, reference: scenarioReference === null ? null : outcomes[scenarioReference].scenario,
      outcomes, decision: decision.map((item) => alternative ? item : { variable: item.variable, original: item.original, format: item.format }),
      sensitivity, alternative, exposure, exploration,
    },
  };
}
