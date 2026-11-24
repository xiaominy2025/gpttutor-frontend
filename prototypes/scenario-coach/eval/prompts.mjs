import { promptVersion } from '../advisor-baseline.mjs';
import { outputLimit, promptMessages, variants } from '../advisor-prompt.mjs';

export { variants };
export const generation = Object.freeze({ model: 'gpt-6-luna', outputLimit, judgeOutputLimit: 640 });

export function generationMessages(item, candidate = promptVersion) {
  return promptMessages(item.facts, item.businessContext, candidate);
}
