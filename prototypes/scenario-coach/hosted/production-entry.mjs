import { alphaAdmissionClient } from './alpha-admission-client.mjs';
import { alphaAdmissionTransport } from './alpha-admission-transport.mjs';
import { alphaScenarioLambda } from './alpha-lambda.mjs';
import { alphaScenarioProvider } from './alpha-provider.mjs';

const apiId = 'eoszayfkqd';
const origin = 'https://www.engentlabs.com';
const endpoint = new URL('https://' + apiId + '.execute-api.us-east-1.amazonaws.com/internal/coaches/scenario/ai');

const live = alphaScenarioLambda({
  apiId, origin,
  createAdmission: () => alphaAdmissionClient(alphaAdmissionTransport({ endpoint })),
  provider: alphaScenarioProvider({ parameter: '/decisionnavigator-prod/openai-api-key' }),
});

export async function handler(event) {
  if (process.env.SCENARIO_PRODUCTION_MODE === 'live') return live(event);
  return {
    statusCode: 503,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify({ error: 'AI advice is temporarily unavailable. Discover Insights remains available.' }),
  };
}
