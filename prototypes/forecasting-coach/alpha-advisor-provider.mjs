import { openAIQuotaProvider } from "./advisor-transport.mjs";
export { boundAdvisorInputTokens } from "./advisor-transport.mjs";

// Rates are integer micro-USD per million billed tokens. Charge all input
// at the approved conservative uncached/cache-write ceiling.
export function openAIAdvisorProvider({
  model, inputRate, outputRate, ...options
}) {
  if (!model || ![inputRate, outputRate].every(value => Number.isSafeInteger(value) && value > 0)) {
    throw new Error("Invalid Forecasting provider configuration.");
  }
  const price = (input, output) => Math.ceil((input * inputRate + output * outputRate) / 1_000_000);
  const transport = openAIQuotaProvider({ ...options, model });
  return {
    async plan(input, outputLimit) {
      const plan = await transport.plan(input, outputLimit);
      return { ...plan, reservation: price(plan.inputBound, outputLimit) };
    },
    async prepare(plan) {
      const send = await transport.prepare(plan);
      return async () => {
        const result = await send();
        return { ...result, cost: price(result.inputTokens, result.outputTokens) };
      };
    }
  };
}
