import { createAdmissionTransport } from './signed-admission-transport.mjs';
import { createQuotaProbe } from './quota-probe.mjs';

const endpoint = new URL('https://eoszayfkqd.execute-api.us-east-1.amazonaws.com/internal/coaches/scenario/ai');
const allowedOperations = new Set(['master', 'verify', 'acquire', 'dispatch', 'finish']);

export function createProductionQuotaProbe(send = createAdmissionTransport({ endpoint, allowedOperations })) {
  const probe = createQuotaProbe({ origin: 'https://www.engentlabs.com', environment: 'prod', send });
  return async event => ({ ...await probe(event), syntheticIngress: true });
}

export const handler = createProductionQuotaProbe();
