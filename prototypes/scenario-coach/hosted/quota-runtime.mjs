import { createAdmissionTransport } from './alpha-admission-transport.mjs';
import { scenarioGateway } from './scenario-gateway.mjs';
import { quotaAdmissionClient, quotaOperations } from './quota-admission-client.mjs';
import { quotaAdvisor, quotaAdvisorRoute } from './quota-advisor-handler.mjs';
import { scenarioQuotaProvider } from './quota-provider.mjs';

export function createScenarioQuotaRuntime({ environment, apiId, origin }) {
  const endpoint = new URL('https://' + apiId + '.execute-api.us-east-1.amazonaws.com/internal/coaches/scenario/ai');
  const provider = scenarioQuotaProvider({ parameter: '/decisionnavigator-' + environment + '/openai-api-key' });
  const live = scenarioGateway({
    apiId, origin, route: quotaAdvisorRoute,
    createHandler: () => quotaAdvisor({ origin, provider,
      admission: quotaAdmissionClient({ environment, send: createAdmissionTransport({ endpoint, allowedOperations: quotaOperations }) }),
    }),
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
