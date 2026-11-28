import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { boundAdvisorInputTokens } from '../../forecasting-coach/alpha-advisor-provider.mjs';

export function simulationQuotaProvider({ parameter, ssm = new SSMClient({ region: 'us-east-1', maxAttempts: 1 }),
  fetcher = fetch }) {
  return {
    async plan(input, maxOutput) {
      const body = { model: 'gpt-6-luna', input, max_output_tokens: maxOutput, store: false,
        service_tier: 'default', reasoning: { effort: 'none' } };
      return { body, inputBound: boundAdvisorInputTokens(body) };
    },
    async prepare({ body }) {
      const { Parameter } = await ssm.send(new GetParameterCommand({ Name: parameter, WithDecryption: true }), {
        abortSignal: AbortSignal.timeout(2500),
      });
      const key = Parameter?.Value;
      if (Parameter?.Name !== parameter || Parameter.Type !== 'SecureString' || !/^sk-[A-Za-z0-9_-]{20,}$/.test(key ?? '')) {
        throw Error('Simulation provider credential unavailable.');
      }
      return async () => {
        const response = await fetcher('https://api.openai.com/v1/responses', {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
          headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        if (!response.ok) throw Error('Unconfirmed provider outcome.');
        const result = await response.json();
        const usage = result.usage;
        const draft = result.status === 'completed' && Array.isArray(result.output)
          ? result.output.filter(item => item.type === 'message' && item.role === 'assistant')
            .flatMap(item => item.content ?? []).filter(part => part.type === 'output_text')
            .map(part => part.text).join('\n').trim() : '';
        return { draft, ...(usage == null ? {} : { reportedUsage: {
          inputTokens: usage?.input_tokens, outputTokens: usage?.output_tokens,
        } }) };
      };
    },
  };
}
