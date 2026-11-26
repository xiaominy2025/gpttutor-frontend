import { advisorMessages } from '../advisor-baseline.mjs';
import { expectedOutcome, summarize } from './outcomes.js';

export const questions = [
  'How does the proposed decision perform under uncertainty?',
  'Which uncertain variables deserve management attention?',
  'How do alternative decisions change economic performance and risk?',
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
    matchedDraws: Boolean(decision), independentInputs: true,
    sensitivity: result.series[selected].sensitivity.map((rho, i) => ({ label: labels[i], rho }))
      .sort((a,b) => Math.abs(b.rho ?? 0) - Math.abs(a.rho ?? 0)) };
}

export function discoverInsights(evidence, format, alternative, chance) {
  const { alternatives, coverage, direction, selected, target, sensitivity } = evidence;
  const row = alternatives[selected];
  const strongest = sensitivity.find(({ rho }) => rho !== null && rho !== 0);
  const descriptions = alternatives.map(({ value, mean, low, high, probability }) =>
    alternative(value) + ' has an expected outcome of ' + format(mean) + ', an adverse bound of ' +
    format(direction === 'min' ? high : low) + (probability === null ? '.' : ', and a ' + chance(probability) + ' chance of meeting the target.'));
  return { findings: [
    [{ text: 'For ' + (evidence.decision ? evidence.decision + ' ' + alternative(row.value) : 'the workbook reference') + ', expected outcome is ' + format(row.mean) + '. The central ' + coverage + '% range is ' + format(row.low) +
      ' to ' + format(row.high) + (target === null ? '. Enter a target to estimate attainment.' :
        '. ' + chance(row.probability) + ' of trials reached ' + (direction === 'min' ? 'at most ' : 'at least ') + format(target) + '.') }],
    [{ text: strongest ? strongest.label + ' has the strongest observed monotonic association (Spearman ' + strongest.rho.toFixed(3) +
      '). Investigate the assumptions behind this association. Rank correlation cannot establish causality or reliably detect reversals and interactions.' :
      'No nonzero rank association was observed. Reversals and interactions can still matter.' }],
    alternatives.length > 1 ? descriptions.map(text => ({text})) : [{ text: 'Map a decision input and run alternatives to compare trade-offs.' }],
  ] };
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
