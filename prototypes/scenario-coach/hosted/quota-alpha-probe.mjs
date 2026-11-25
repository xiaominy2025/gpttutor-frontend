import { alphaAdmissionTransport } from './alpha-admission-transport.mjs';
import { createQuotaProbe } from './quota-probe.mjs';

export function createAlphaQuotaProbe(send = alphaAdmissionTransport()) {
  return createQuotaProbe({ origin: 'https://d6owpirihdsus.cloudfront.net', environment: 'alpha', send });
}

export const handler = createAlphaQuotaProbe();
