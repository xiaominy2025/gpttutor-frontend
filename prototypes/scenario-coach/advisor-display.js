import { compactValue } from './analytical-display.js';

const monetary = /([$€£¥])((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?![\d,]|\.\d|[KMB]\b)/g;
const percentage = /(?<![\w.])\d+\.\d+%/g;

// Preserve separate values when compact rounding would make them identical.
function formatDistinct(text, pattern, format) {
  const displays = new Map();
  const amounts = new Map();
  for (const match of text.matchAll(pattern)) {
    const [display, amount] = format(match);
    displays.set(match[0], display);
    const values = amounts.get(display) ?? new Set();
    values.add(amount);
    amounts.set(display, values);
  }
  return text.replace(pattern, literal => {
    const display = displays.get(literal);
    return amounts.get(display).size === 1 ? display : literal;
  });
}

export function formatAdvisorText(text) {
  const currencies = formatDistinct(text, monetary, ([literal, currency, amount]) => {
    const value = Number(amount.replaceAll(',', ''));
    return [Number.isFinite(value) && (value === 0 || value >= 1000) ? compactValue(value, currency) : literal, value];
  });
  return formatDistinct(currencies, percentage, ([literal]) => {
    const value = Number(literal.slice(0, -1));
    return [Number.isFinite(value) ? compactValue(value / 100, '0%') : literal, value];
  });
}

export const advisorRequestBody = (insights, businessContext) => insights?.facts ? JSON.stringify({
  facts: insights.facts, selection: insights.selection, businessContext: businessContext.trim(),
}) : '';
