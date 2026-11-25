import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { boundAdvisorInputTokens, openAIAdvisorProvider } from '../../forecasting-coach/alpha-advisor-provider.mjs';

const alphaModelParameter = '/decisionnavigator-alpha/openai-api-key';

export function alphaScenarioProvider({
  ssm = new SSMClient({ region: 'us-east-1', maxAttempts: 1 }),
  fetcher = fetch, parameter = alphaModelParameter,
} = {}) {
  return openAIAdvisorProvider({
    model: 'gpt-6-luna',
    inputRate: 125_000,
    outputRate: 500_000,
    boundInputTokens: boundAdvisorInputTokens,
    fetcher,
    async readCredential() {
      const result = await ssm.send(new GetParameterCommand({ Name: parameter, WithDecryption: true }), {
        abortSignal: AbortSignal.timeout(2500),
      });
      if (result.Parameter?.Name !== parameter || result.Parameter.Type !== 'SecureString' ||
          !/^sk-[A-Za-z0-9_-]{20,}$/.test(result.Parameter.Value ?? '')) {
        throw new Error('Alpha provider credential unavailable.');
      }
      return result.Parameter.Value;
    },
  });
}
