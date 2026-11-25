import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { alphaAdmissionTransport } from './alpha-admission-transport.mjs';

const alphaOrigin = 'https://d6owpirihdsus.cloudfront.net';
const accepted = (result, field) => result.status === 200 && result.body?.[field] === true;
const denied = result => [400, 401, 403, 409, 429].includes(result.status);

export function createAdmissionProbe(send = alphaAdmissionTransport(), origin = alphaOrigin) {
  return async event => {
    const sourceIp = event?.requestContext?.http?.sourceIp;
    const cookie = event?.cookies?.find(value => typeof value === 'string' &&
      /^__Host-engent-navigator=[^;\s]+$/.test(value));
    if (event?.headers?.origin !== origin || !isIP(sourceIp ?? '') || !cookie) {
      return { ok: false, checks: { context: false } };
    }
    const proof = { origin, cookie, sourceIp };
    const checks = {};
    try {
      checks.master = accepted(await send('master'), 'enabled');
      checks.invalidCookie = denied(await send('verify', { ...proof, cookie: '__Host-engent-navigator=invalid' }));
      checks.wrongOrigin = denied(await send('verify', { ...proof, origin: 'https://invalid.example' }));
      checks.validCookie = accepted(await send('verify', proof), 'verified');
      if (!Object.values(checks).every(Boolean)) return { ok: false, checks };
      const request = { ...proof, requestId: randomUUID(), model: 'gpt-6-luna', requestBytes: 512, maxOutputTokens: 640 };
      const admission = await send('admit', request);
      const leaseId = admission.body?.leaseId;
      checks.reservation = admission.status === 200 && admission.body.reservationMicros === 832 && leaseId === request.requestId;
      if (leaseId !== request.requestId) return { ok: false, checks };
      try {
        checks.replayedAdmission = denied(await send('admit', request));
      } finally {
        const settlement = await send('settle', { leaseId, notDispatched: true });
        checks.zeroSettlement = settlement.status === 200 && settlement.body?.costMicros === 0;
      }
      if (checks.zeroSettlement) {
        checks.replayedSettlement = denied(await send('settle', { leaseId, notDispatched: true }));
      }
      return { ok: Object.values(checks).every(Boolean), checks };
    } catch {
      return { ok: false, checks, interrupted: true };
    }
  };
}

export const handler = createAdmissionProbe();
