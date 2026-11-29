import { createHostedAdvisor } from './hosted-advisor.mjs';
import { optimizationQuotaProvider } from './quota-provider.mjs';
import { createAdmissionTransport } from './signed-admission-transport.mjs';

const apiId = '8qmgd1ghdi';
const origin = 'https://d6owpirihdsus.cloudfront.net';
export const alphaCredentialParameter = '/decisionnavigator-alpha/openai-api-key';
export const alphaAdmissionPath = '/internal/coaches/optimization/ai';
const mode = process.env.OPTIMIZATION_QUOTA_MODE;
const realProvider = optimizationQuotaProvider({ parameter: alphaCredentialParameter });

// Probe runs the same role, credential check and admission transaction without a provider call.
const provider = mode === 'probe' ? {
  plan: realProvider.plan,
  async prepare(plan) {
    await realProvider.prepare(plan);
    return async () => ({ status: 'probe', output: [] });
  },
} : realProvider;

export const handler = createHostedAdvisor({
  apiId,
  origin,
  enabled: () => mode === 'live' || mode === 'probe',
  provider,
  admissionTransport: createAdmissionTransport({
    endpoint: new URL('https://' + apiId + '.execute-api.us-east-1.amazonaws.com' + alphaAdmissionPath),
    allowedOperations: new Set(['acquire', 'dispatch', 'finish']),
  }),
});
