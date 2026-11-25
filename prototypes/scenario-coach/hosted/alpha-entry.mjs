import { alphaAdmissionClient } from './alpha-admission-client.mjs';
import { alphaScenarioLambda } from './alpha-lambda.mjs';
import { alphaScenarioProvider } from './alpha-provider.mjs';

export const handler = alphaScenarioLambda({
  origin: 'https://d6owpirihdsus.cloudfront.net',
  createAdmission: alphaAdmissionClient,
  provider: alphaScenarioProvider(),
});
