import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { alphaAdmissionTransport } from './alpha-admission-transport.mjs';
import { scenarioAdvisorRoute } from './advisor-handler.mjs';

const origin = 'https://d6owpirihdsus.cloudfront.net';
const reply = (statusCode, body) => ({
  statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  body: JSON.stringify(body),
});

export function createIngressProbe({ expectedIpHash, startsAt, endsAt, now = Date.now, send = alphaAdmissionTransport() }) {
  return async event => {
    const context = event?.requestContext;
    if (event?.version !== '2.0' || context?.apiId !== '8qmgd1ghdi' || context.stage !== '$default' ||
        event.rawPath !== scenarioAdvisorRoute || event.routeKey !== 'POST ' + scenarioAdvisorRoute ||
        context.http?.method !== 'POST') return reply(404, { ok: false });
    if (!/^[a-f\d]{64}$/.test(expectedIpHash ?? '') || !Number.isSafeInteger(startsAt) ||
        !Number.isSafeInteger(endsAt) || endsAt <= startsAt || endsAt - startsAt > 300_000 ||
        now() < startsAt || now() >= endsAt) return reply(503, { ok: false });
    if (event.headers?.origin !== origin || event.headers?.['sec-fetch-site'] === 'cross-site') {
      return reply(403, { ok: false });
    }
    const sourceIp = context.http.sourceIp;
    if (typeof sourceIp !== 'string' || !isIP(sourceIp) ||
        createHash('sha256').update(sourceIp).digest('hex') !== expectedIpHash) {
      return reply(403, { ok: false, networkMatched: false });
    }
    const cookie = event.cookies?.find(value => typeof value === 'string' &&
      /^__Host-engent-navigator=[^;\s]+$/.test(value));
    if (!cookie) return reply(401, { ok: false, networkMatched: true });
    try {
      const result = await send('verify', { origin, cookie, sourceIp });
      if (result.status === 200 && result.body?.verified === true) {
        return reply(200, { ok: true, networkMatched: true, proofVerified: true });
      }
      if ([400, 401, 403].includes(result.status)) {
        return reply(401, { ok: false, networkMatched: true, proofVerified: false });
      }
    } catch { /* Never expose proof, network, or upstream details. */ }
    return reply(503, { ok: false });
  };
}
