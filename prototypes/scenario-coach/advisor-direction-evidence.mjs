import { advisorEvidence } from './advisor-evidence.mjs';

export const directionEvidenceVersion = 'scenario-evidence-v068';
const difference = (original, alternative) => Number((alternative - original).toPrecision(12));

export function directionEvidence(facts, businessContext) {
  const evidence = advisorEvidence(facts, businessContext);
  const { calculated } = evidence;
  const { direction, outcomes } = facts;
  calculated.objective.preference = { min: 'minimize', max: 'maximize' }[direction];
  const comparison = (original, alternative) => {
    const change = difference(original, alternative);
    const effect = !direction ? 'unspecified' : change === 0 ? 'unchanged'
      : (direction === 'min' ? change < 0 : change > 0) ? 'improves' : 'worsens';
    return [original, alternative, change, effect];
  };
  if (calculated.userAlternative) {
    const { source, decisions } = calculated.userAlternative;
    calculated.userAlternative = {
      source, decisions,
      columns: ['scenario', 'original outcome', 'alternative outcome', 'alternative minus original', 'effect on objective'],
      comparisons: outcomes.map(({ scenario, original, alternative }) => [scenario, ...comparison(original, alternative)]),
    };
    delete calculated.originalScenarios;
  }
  if (calculated.automaticProbe && direction) {
    const { source, variable, original, alternative, format, testedWorst, testedBest } = calculated.automaticProbe;
    const values = outcomes.map((row) => row.original);
    const low = Math.min(...values);
    const high = Math.max(...values);
    calculated.automaticProbe = {
      source, variable, original, alternative, format,
      columns: ['original outcome', 'probe outcome', 'probe minus original', 'effect on objective'],
      worstOutcome: comparison(direction === 'min' ? high : low, testedWorst),
      bestOutcome: comparison(direction === 'min' ? low : high, testedBest),
    };
  }
  return evidence;
}
