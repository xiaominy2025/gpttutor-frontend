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

export function discoverInsights(evidence, format, alternative, chance) {
  const { alternatives, direction, selected, target, sensitivity } = evidence;
  const row = alternatives[selected];
  const strongest = sensitivity.find(({ rho }) => rho !== null && rho !== 0);
  const bound = entry => direction === 'min' ? entry.high : entry.low;
  const tradesOff = entry => Math.sign(entry.mean - row.mean) * Math.sign(bound(entry) - bound(row)) < 0;
  const comparison = alternatives.filter(entry => entry !== row).sort((a,b) =>
    Number(tradesOff(b)) - Number(tradesOff(a)) || Math.abs(b.mean - row.mean) - Math.abs(a.mean - row.mean))[0];
  const relative = (a, b) => a === b ? 'the same' : a > b ? 'a higher' : 'a lower';
  const comparisonText = comparison && 'For ' + evidence.decision + ', ' + alternative(comparison.value) + ' versus ' +
    alternative(row.value) + ' has ' + relative(comparison.mean, row.mean) + ' expected outcome and ' +
    relative(bound(comparison), bound(row)) + (direction === 'min' ? ' upper percentile outcome' : ' lower percentile outcome') + (target === null ? '.' :
      ', with ' + relative(comparison.probability, row.probability) + ' chance of meeting the target.');
  const atRisk = direction === 'min' ? bound(row) > target : bound(row) < target;
  return { findings: [
    [{ text: 'For ' + (evidence.decision ? evidence.decision + ' ' + alternative(row.value) : 'the workbook reference') +
      ', expected outcome is ' + format(row.mean) + '. ' + (target === null ? 'Enter a target to estimate attainment.' :
        chance(row.probability) + ' of trials reached ' + (direction === 'min' ? 'at most ' : 'at least ') + format(target) +
        (atRisk ? '. The adverse percentile bound misses that target.' : '. The adverse percentile bound meets that target.')) }],
    [{ text: strongest ? strongest.label + ' has the strongest observed monotonic association (Spearman ' + strongest.rho.toFixed(3) +
      '). Investigate the assumptions behind this association. Rank correlation cannot establish causality or reliably detect reversals and interactions.' :
      'No nonzero rank association was observed. Reversals and interactions can still matter.' }],
    comparisonText ? [{ text: comparisonText }] : [{ text: evidence.decision ? 'Run alternatives to compare trade-offs.' : 'Map a decision input to compare trade-offs.' }],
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
