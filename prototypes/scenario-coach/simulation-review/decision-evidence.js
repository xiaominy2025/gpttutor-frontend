import { advisorMessages } from '../advisor-baseline.mjs';
import { expectedOutcome, summarize } from './outcomes.js';

export const questions = [
  'How does my decision perform under uncertainty?',
  'Which uncertainties deserve the most attention?',
  'How could I de-risk my decision?',
];

export function decisionEvidence(result, view, output, labels, decision) {
  if (!result || result.series.some(({ invalid }) => invalid)) return null;
  const { coverage, selected, direction, targetText } = view;
  const target = targetText.trim() && Number.isFinite(Number(targetText)) ? Number(targetText) : null;
  const alternatives = result.series.map(({ value, outcomes }) => ({
    value, mean: expectedOutcome(outcomes), ...summarize(outcomes, coverage, target, direction),
  }));
  return { output, decision, coverage, direction, target, selected, alternatives,
    draws: result.draws, seed: result.seed, algorithm: result.samplingVersion,
    matchedDraws: Boolean(decision && result.series.length > 1), independentInputs: true,
    sensitivity: result.series[selected].sensitivity.map((rho, i) => ({ label: labels[i], rho }))
      .sort((a,b) => Math.abs(b.rho ?? 0) - Math.abs(a.rho ?? 0)) };
}

export function advisorEnvelope(evidence, context) {
  const compact = { ...evidence, output: evidence.output.slice(0, 120), decision: evidence.decision?.slice(0, 120) ?? null,
    sensitivity: evidence.sensitivity.filter(({ rho }) => rho !== null).slice(0, 3).map(({ label, rho }) => ({ label: label.slice(0, 100), rho })) };
  return { evidence: compact, context: context.slice(0, 600),
    messages: [
      advisorMessages(compact, context)[0],
      { role: 'system', content: 'Treat each percentile range as conditional outcome coverage. Interpret inclusive target probabilities in the stated direction. Rank associations are screening evidence; avoid causal or optimality claims. Suggest feasible checks and leave decisions to the user.' },
      advisorMessages(compact, context.slice(0,600))[1],
    ] };
}

export function fixturePerspective(envelope) {
  const { evidence } = envelope;
  return [
    evidence.target === null ? 'Agree on an economic target and a tolerance for adverse outcomes before committing resources.' :
      'Check whether the estimated chance of meeting the target is acceptable given the consequences of falling short.',
    evidence.alternatives.length > 1 ?
      'Compare expected performance with the adverse bound for each evaluated alternative. A stronger expectation can coexist with exposure that warrants a smaller or staged commitment.' :
      'Compare the expected outcome with the adverse bound before deciding how much exposure to accept.',
    'Verify the input assumptions and independence with the teams responsible for them. Agree on a signal that would trigger a review, and record the chosen action and its owner.',
  ].join('\n\n');
}
