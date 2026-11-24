import { candidates } from './v067-prompts.mjs';

export const executiveVersion = 'scenario-management-executive-v068';
export const executivePrompt = candidates.executive + ' Follow the stated effect on the objective for each scenario. The raw difference describes the change in the measured value; the stated effect already accounts for whether lower or higher is preferred. Keep a user-selected alternative separate from an automatic screen. Names identify cases, not their economic ranking. Explain what the trade-off means for this organization’s ability or willingness to commit. When useful, say what new information would change the choice and what management could then reconsider.';

export function executiveMessages(evidence) {
  return [{ role: 'system', content: executivePrompt }, { role: 'user', content: JSON.stringify(evidence) }];
}
