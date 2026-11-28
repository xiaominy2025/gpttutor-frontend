
import { createHostedAdvisor } from './hosted-advisor.mjs';
import { simulationQuotaProvider } from './quota-provider.mjs';
import { createAdmissionTransport } from './signed-admission-transport.mjs';

const apiId = '8qmgd1ghdi';
const origin = 'https://d6owpirihdsus.cloudfront.net';
export const alphaCredentialParameter = '/decisionnavigator-alpha/openai-api-key';
export const alphaAdmissionPath = '/internal/coaches/simulation/ai';

export const handler = createHostedAdvisor({
  apiId,
  origin,
  enabled: () => process.env.SIMULATION_QUOTA_MODE === 'live',
  provider: simulationQuotaProvider({ parameter: alphaCredentialParameter }),
  admissionTransport: createAdmissionTransport({
    endpoint: new URL('https://' + apiId + '.execute-api.us-east-1.amazonaws.com' + alphaAdmissionPath),
    allowedOperations: new Set(['acquire', 'dispatch', 'finish']),
  }),
});
