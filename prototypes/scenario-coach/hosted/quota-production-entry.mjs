import { createScenarioQuotaRuntime } from './quota-runtime.mjs';

export const handler = createScenarioQuotaRuntime({
  environment: 'prod', apiId: 'eoszayfkqd', origin: 'https://www.engentlabs.com',
});
