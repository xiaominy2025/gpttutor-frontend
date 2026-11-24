import { advisorMessages, outputLimit, promptVersion } from '../advisor-prompt.mjs';

export const generation = Object.freeze({ model: 'gpt-6-luna', outputLimit, judgeOutputLimit: 640 });
export const variants = Object.freeze({
  'strategy-v1': 'Open with the decision management must make, framed by the stated strategy as a criterion. Do not echo the strategy. Explain what exposure is worth accepting and what evidence would change the timing or scale of the commitment.',
  'adaptive-v1': 'Identify one scenario trade-off and one observable business signal. Connect that signal to a practical review of commitment, timing, or scale. Describe the economic consequence management should reconsider and what it must verify before relying on flexibility.',
  'judgment-v1': 'Give most attention to the competing reasons to accept or limit exposure. Explain the cost of excessive caution when supported. Translate the evidence into a feasible next review. Avoid repeating case names, figures, sensitivity metrics, or strategic context unless essential.',
});

export function generationMessages(item, candidate = promptVersion) {
  const messages = advisorMessages(item.facts, item.businessContext);
  if (candidate !== promptVersion) {
    if (!Object.hasOwn(variants, candidate)) throw Error('Unknown candidate.');
    messages[0].content += '\n\nEditorial emphasis: ' + variants[candidate];
  }
  return messages;
}
