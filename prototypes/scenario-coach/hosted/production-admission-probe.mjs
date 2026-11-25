import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { alphaAdmissionTransport } from './alpha-admission-transport.mjs';
import { createAdmissionProbe } from './alpha-admission-probe.mjs';

const origin = 'https://www.engentlabs.com';
const endpoint = new URL('https://eoszayfkqd.execute-api.us-east-1.amazonaws.com/internal/coaches/scenario/ai');
const parameter = '/decisionnavigator-prod/openai-api-key';

export function createProductionProbe({
  send = alphaAdmissionTransport({ endpoint }),
  ssm = new SSMClient({ region: 'us-east-1', maxAttempts: 1 }),
} = {}) {
  const verify = createAdmissionProbe(send, origin);
  return async event => {
    const result = await verify(event);
    if (!result.ok) return result;
    let credentialFormat = false;
    try {
      const { Parameter } = await ssm.send(new GetParameterCommand({ Name: parameter, WithDecryption: true }), {
        abortSignal: AbortSignal.timeout(2500),
      });
      credentialFormat = Parameter?.Name === parameter && Parameter.Type === 'SecureString' &&
        /^sk-[A-Za-z0-9_-]{20,}$/.test(Parameter.Value ?? '');
    } catch { /* Expose only the check result. */ }
    return { ok: credentialFormat, checks: { ...result.checks, credentialFormat } };
  };
}

export const handler = createProductionProbe();
