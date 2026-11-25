import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { createIngressProbe } from './alpha-ingress-probe.mjs';

const sourceIp = '192.0.2.10';
const origin = 'https://d6owpirihdsus.cloudfront.net';
const rawPath = '/api/platform/scenario/management-perspective';
const request = (ip = sourceIp) => ({
  version: '2.0', routeKey: 'POST ' + rawPath, rawPath,
  requestContext: { apiId: '8qmgd1ghdi', stage: '$default', http: { method: 'POST', sourceIp: ip } },
  headers: { origin, 'x-forwarded-for': sourceIp }, cookies: ['__Host-engent-navigator=fixture'],
});

test('browser ingress verifies only the exact Alpha gateway network and fresh proof', async () => {
  let calls = 0, time = 2000;
  const probe = createIngressProbe({
    expectedIpHash: createHash('sha256').update(sourceIp).digest('hex'),
    startsAt: 1000, endsAt: 3000, now: () => time,
    async send(operation, data) {
      calls++;
      assert.equal(operation, 'verify');
      assert.equal(data.sourceIp, sourceIp);
      return { status: 200, body: { verified: true } };
    },
  });
  assert.equal((await probe(request('192.0.2.20'))).statusCode, 403);
  assert.equal((await probe({ ...request(), cookies: [] })).statusCode, 401);
  assert.equal((await probe({ ...request(), headers: { origin: 'https://wrong.example' } })).statusCode, 403);
  assert.equal((await probe({ ...request(), routeKey: '$default' })).statusCode, 404);
  assert.equal(calls, 0);
  const result = await probe(request());
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.deepEqual(JSON.parse(result.body), { ok: true, networkMatched: true, proofVerified: true });
  time = 3000;
  assert.equal((await probe(request())).statusCode, 503);
  assert.equal(calls, 1);
});
