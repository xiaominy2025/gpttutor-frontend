import { createAdmissionTransport } from './signed-admission-transport.mjs';
export { createAdmissionTransport } from './signed-admission-transport.mjs';

const alphaEndpoint = new URL('https://8qmgd1ghdi.execute-api.us-east-1.amazonaws.com/internal/coaches/scenario/ai');
const operations = new Set(['verify', 'admit', 'dispatch', 'settle', 'master', 'acquire', 'finish']);

export function alphaAdmissionTransport({ endpoint = alphaEndpoint, ...options } = {}) {
  return createAdmissionTransport({ ...options, endpoint, allowedOperations: operations });
}
