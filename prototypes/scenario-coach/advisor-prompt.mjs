import { advisorMessages as baselineMessages, outputLimit, promptVersion as baselineVersion } from './advisor-baseline.mjs';

export { outputLimit };
export const variants = Object.freeze({
  'strategy-v1': 'Open with the decision management must make, framed by the stated strategy as a criterion. Do not echo the strategy. Explain what exposure is worth accepting and what evidence would change the timing or scale of the commitment.',
  'adaptive-v1': 'Identify one scenario trade-off and one observable business signal. Connect that signal to a practical review of commitment, timing, or scale. Describe the economic consequence management should reconsider and what it must verify before relying on flexibility.',
  'judgment-v1': 'Give most attention to the competing reasons to accept or limit exposure. Explain the cost of excessive caution when supported. Translate the evidence into a feasible next review. Avoid repeating case names, figures, sensitivity metrics, or strategic context unless essential.',
  'judgment-v2': 'Write the management implication without reporting any numerical figures or derived arithmetic. Name the mapped measure once. A tested probe is a screening result and a manual alternative is a user choice; distinguish them without assuming feasibility. Describe downside protection or foregone return only for the cases that support it. A sensitivity spread ranks attention; it does not establish a slope, cause, probability, or action threshold. Give a concrete choice between two plausible commitments. Say what the organization must be able to absorb or preserve, identify one observable business signal, and link it to the next review of commitment, scale, or timing. Omit context paraphrase, generic caveats and recaps.',
});

export function promptMessages(facts, context, variant = baselineVersion) {
  const messages = baselineMessages(facts, context);
  if (variant !== baselineVersion) {
    if (!Object.hasOwn(variants, variant)) throw Error('Unknown Advisor prompt variant.');
    messages[0].content += '\n\nEditorial emphasis: ' + variants[variant];
  }
  return messages;
}

export const promptVersion = baselineVersion;
export const advisorMessages = (facts, context) => promptMessages(facts, context, promptVersion);
