import { directionEvidence } from './advisor-direction-evidence.mjs';

export const advisorContextVersion = 'scenario-advisor-context-v070-stage2';
export const selectionRulesVersion = 'scenario-advisor-selection-v2';

const unit = (format = '') => format.split(';')[0].replace(/"[^"]*"|\[[^\]]*\]/g, '').includes('%')
  ? '%' : format.match(/[$€£¥]/)?.[0] ?? 'unknown';
const order = (down, up) => down > up ? 'downside exceeds upside'
  : up > down ? 'upside exceeds downside' : 'balanced';
const directions = { min: 'minimize', max: 'maximize' };
const label = (value, fallback) => /![A-Z]{1,3}[1-9][0-9]*(?:\s|$)/.test(value) ? fallback : value;
const compareSpread = (alternative, original) => alternative > original ? 'increases'
  : alternative < original ? 'decreases' : 'unchanged';
const displayPrecision = (value) => Number(value.toPrecision(12));
const quantity = (value, unit) => displayPrecision(unit === '%' ? value * 100 : value);
const range = (values, format) => {
  const symbol = unit(format);
  return { values: values.map((value) => quantity(value, symbol)), unit: symbol };
};

function summarizeExposure(facts, objectiveUnit, magnitudes) {
  const exposure = facts.exposure;
  if (!exposure) {
    const outcomes = facts.outcomes.map(({ original }) => original);
    return { scope: 'original cases without directional reference',
      outcomeRange: [Math.min(...outcomes), Math.max(...outcomes)].map((value) => quantity(value, objectiveUnit)) };
  }
  const { downside, upside } = exposure;
  return {
    scope: 'original relative to reference', reference: facts.reference,
    balance: order(downside, upside),
    ...(downside === 0 || upside === 0 ? { downside: quantity(downside, objectiveUnit), upside: quantity(upside, objectiveUnit) }
      : Math.max(downside, upside) >= 2 * Math.min(downside, upside)
        ? { largerAtLeastTwiceSmaller: true, ...(magnitudes && {
          largerToSmallerRatio: displayPrecision(Math.max(downside, upside) / Math.min(downside, upside)),
        }) } : {}),
    ...(facts.zeroIsMeaningful && facts.outcomes.some(({ original }) => original < 0) && { evaluatedIncrementalLoss: true }),
  };
}

function summarizeUncertainty(facts, selection) {
  const sensitivity = facts.sensitivity;
  if (!sensitivity) return { status: selection.sensitivity };
  const { variable, inputFormat, dominant, crossings, flat, spread } = sensitivity;
  const referenceCases = facts.outcomes.filter(({ scenario }) => scenario === facts.reference);
  const reference = referenceCases.length === 1 ? referenceCases[0].original : null;
  const scopedSmallSpread = Number.isFinite(reference) && reference !== 0 && spread <= Math.abs(reference) * .05;
  return {
    status: scopedSmallSpread ? 'small sampled movement versus reference' : 'ranked',
    scope: 'one input at a time; others at confirmed baseline',
    ...(dominant === false && selection.nextUncertainty ?
      { influential: [label(variable, 'Leading uncertainty'), label(selection.nextUncertainty, 'Next uncertainty')],
        relationship: 'runner-up spread > half the leader' }
      : { influential: [label(variable, 'Leading uncertainty')], ...(dominant === true && { relationship: 'leading spread ≥ twice runner-up' }) }),
    ...(facts.zeroIsMeaningful && crossings.length && { approximateBreakEven: range(crossings, inputFormat) }),
    ...(flat && { limitedMovementRange: range(flat, inputFormat) }),
  };
}

function summarizeAlternative(facts, selection, calculated, objectiveUnit, magnitudes) {
  const selected = calculated.userAlternative;
  if (selected) {
    const comparisons = selected.comparisons;
    const distinct = [...new Set(comparisons.map((row) => row[4]))];
    const improves = comparisons.filter((row) => row[4] === 'improves');
    const worsens = comparisons.filter((row) => row[4] === 'worsens');
    const strongest = (rows) => rows.reduce((best, row) => Math.abs(row[3]) > Math.abs(best[3]) ? row : best);
    const gain = improves.length ? strongest(improves) : null;
    const loss = worsens.length ? strongest(worsens) : null;
    const references = comparisons.filter(([scenario]) => scenario === facts.reference);
    const reference = references.length === 1 ? references[0] : null;
    return {
      source: 'user_selected', scope: 'same complete scenarios',
      decisions: facts.decision.flatMap(({ variable, original, alternative, format }, index) =>
        Number.isFinite(alternative) && original !== alternative
          ? [[label(variable, 'Decision ' + (index + 1)), quantity(alternative, unit(format))]] : []),
      result: distinct.includes('unspecified') ? 'objective direction unspecified'
        : distinct.length === 1 ? distinct[0] + ' in every evaluated scenario' : 'effects differ across evaluated scenarios',
      ...(distinct.length > 1 && { keyCases: {
        ...(gain && { mostImproved: gain[0] }),
        ...(loss && { mostWorsened: loss[0] }),
        ...(reference && { reference: { scenario: reference[0], effect: reference[4] } }),
      } }),
      ...(gain && loss && { testedTradeoff: Math.abs(gain[3]) > Math.abs(loss[3]) ? 'largest improvement exceeds largest deterioration'
        : Math.abs(gain[3]) < Math.abs(loss[3]) ? 'largest deterioration exceeds largest improvement' : 'largest improvement and deterioration have equal magnitude' }),
      ...(magnitudes && gain && loss && { effectMagnitudes: {
        largestImprovement: quantity(Math.abs(gain[3]), objectiveUnit),
        largestDeterioration: quantity(Math.abs(loss[3]), objectiveUnit),
      } }),
      ...(facts.alternative.spread !== undefined && facts.sensitivity && {
        sampledSensitivity: compareSpread(facts.alternative.spread, facts.sensitivity.spread),
      }),
    };
  }
  const screen = calculated.automaticProbe;
  if (screen?.worstOutcome) return {
    source: 'automatic_screen', scope: 'tested scenario extrema; not user-selected',
    decision: { variable: label(screen.variable, 'Decision ' + (facts.decision.findIndex(({ variable }) => variable === screen.variable) + 1)),
      value: quantity(screen.alternative, unit(screen.format)), unit: unit(screen.format) },
    leastFavorableOutcome: screen.worstOutcome[3], mostFavorableOutcome: screen.bestOutcome[3],
    ...(magnitudes && { effectMagnitudes: {
      leastFavorableOutcome: quantity(Math.abs(screen.worstOutcome[2]), objectiveUnit),
      mostFavorableOutcome: quantity(Math.abs(screen.bestOutcome[2]), objectiveUnit),
    } }),
  };
  return { source: selection.alternative === 'evaluation_unavailable' ? 'evaluation_unavailable' : 'none' };
}

// The caller must supply the current confirmed facts object, not the snapshot's own revision identifier.
export function buildAdvisorContext(insights, { currentFacts, businessContext = '', magnitudes = false } = {}) {
  if (!insights?.facts || insights.facts !== currentFacts || !insights.selection) {
    throw Error('Current confirmed Discover Insights are required.');
  }
  const { facts, selection } = insights;
  const { calculated } = directionEvidence(facts, '');
  const objectiveUnit = unit(facts.format);
  return {
    versions: { context: advisorContextVersion, rules: selectionRulesVersion, magnitudes },
    generationContext: {
      objective: { measure: label(facts.objective, 'Primary economic objective'), direction: directions[facts.direction] ?? 'unspecified', unit: objectiveUnit },
      controllableDecisions: facts.decision.map(({ variable, original, format: known }, index) =>
        ({ variable: label(variable, 'Decision ' + (index + 1)), original: quantity(original, unit(known)), unit: unit(known) })),
      discoverInsights: {
        originalExposure: summarizeExposure(facts, objectiveUnit, magnitudes),
        uncertainty: summarizeUncertainty(facts, selection),
        evaluatedAlternative: summarizeAlternative(facts, selection, calculated, objectiveUnit, magnitudes),
      },
      ...(businessContext.trim() && { businessContext: businessContext.trim() }),
      interpretation: 'Scenarios are conditions. Untested actions are conditional. Sensitivity gives no cause or likelihood.',
    },
    validationFacts: facts,
  };
}
