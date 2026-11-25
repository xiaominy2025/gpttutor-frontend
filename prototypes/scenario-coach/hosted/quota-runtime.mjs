import { alphaAdmissionTransport } from './alpha-admission-transport.mjs';
import { alphaScenarioLambda } from './alpha-lambda.mjs';
import { quotaAdmissionClient } from './quota-admission-client.mjs';
import { scenarioQuotaProvider } from './quota-provider.mjs';

export function createScenarioQuotaRuntime({ environment, apiId, origin }) {
  const endpoint = new URL('https://' + apiId + '.execute-api.us-east-1.amazonaws.com/internal/coaches/scenario/ai');
  const live = alphaScenarioLambda({
    apiId, origin,
    createAdmission: () => quotaAdmissionClient({ environment, send: alphaAdmissionTransport({ endpoint }) }),
    provider: scenarioQuotaProvider({ parameter: '/decisionnavigator-' + environment + '/openai-api-key' }),
  });
  return async event => {
    if (process.env.SCENARIO_QUOTA_MODE === 'live') return live(event);
    return {
      statusCode: 503,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify({ error: 'AI advice is temporarily unavailable. Discover Insights remains available.' }),
    };
  };
}
