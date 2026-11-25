import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { alphaAdmissionTransport } from './alpha-admission-transport.mjs';

const origin = 'https://d6owpirihdsus.cloudfront.net';
const accepted = (reply, field) => reply.status === 200 && reply.body?.[field] === true;
const deniedProof = reply => [400, 401, 403].includes(reply.status);

export function createAlphaQuotaProbe(send = alphaAdmissionTransport()) {
  const call = (operation, fields = {}) => send(operation, { ...fields, contractVersion: 2 });
  return async event => {
    const sourceIp = event?.requestContext?.http?.sourceIp;
    const cookie = event?.cookies?.find(value => typeof value === 'string' &&
      /^__Host-engent-navigator=[^;\s]+$/.test(value));
    if (event?.headers?.origin !== origin || !isIP(sourceIp ?? '') || !cookie) {
      return { ok: false, checks: { context: false } };
    }
    const proof = { origin, sourceIp, cookie };
    const checks = {};
    try {
      checks.master = accepted(await call('master'), 'enabled');
      checks.invalidProof = deniedProof(await call('verify', { ...proof, cookie: '__Host-engent-navigator=invalid' }));
      checks.wrongOrigin = deniedProof(await call('verify', { ...proof, origin: 'https://invalid.example' }));
      checks.validProof = accepted(await call('verify', proof), 'verified');
      if (!Object.values(checks).every(Boolean)) return { ok: false, checks };

      const parameters = { ...proof, model: 'gpt-6-luna', requestBytes: 512, maxOutputTokens: 640 };
      for (const outcome of ['not_dispatched', 'completed']) {
        const request = { ...parameters, requestId: randomUUID() };
        const result = await call('acquire', request);
        const leaseId = result.body?.leaseId;
        const lease = { leaseId };
        checks[outcome + '_acquired'] = accepted(result, 'admitted') && leaseId === request.requestId &&
          result.body.coach === 'scenario' && result.body.environment === 'alpha' && result.body.noRetry === true;
        if (!checks[outcome + '_acquired']) return { ok: false, checks };

        if (outcome === 'completed') {
          const dispatch = await call('dispatch', lease);
          checks.dispatch = accepted(dispatch, 'allowed') && dispatch.body.noRetry === true;
          if (!checks.dispatch) return { ok: false, checks };
        }
        // A completed fixture represents confirmed provider completion. This probe never calls a provider.
        checks[outcome + '_finish'] = accepted(await call('finish', { ...lease, outcome }), 'finished');
        if (!checks[outcome + '_finish']) return { ok: false, checks };
        checks[outcome + '_replay'] = (await call('acquire', request)).status === 409 &&
          (await call('finish', { ...lease, outcome })).status === 409;
        if (!checks[outcome + '_replay']) return { ok: false, checks };
        if (outcome === 'completed') checks.dispatchReplay = (await call('dispatch', lease)).status === 409;
      }
      return { ok: Object.values(checks).every(Boolean), checks };
    } catch {
      return { ok: false, checks, interrupted: true };
    }
  };
}

export const handler = createAlphaQuotaProbe();
