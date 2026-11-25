import { createScenarioQuotaRuntime } from './quota-runtime.mjs';

export const handler = createScenarioQuotaRuntime({
  environment: 'alpha', apiId: '8qmgd1ghdi', origin: 'https://d6owpirihdsus.cloudfront.net',
});
