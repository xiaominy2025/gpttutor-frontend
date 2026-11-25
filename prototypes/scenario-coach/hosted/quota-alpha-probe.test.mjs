import test from 'node:test';
import assert from 'node:assert/strict';
import { createAlphaQuotaProbe } from './quota-alpha-probe.mjs';

const origin = 'https://d6owpirihdsus.cloudfront.net';
const event = {
  headers: { origin }, cookies: ['__Host-engent-navigator=fixture'],
  requestContext: { http: { sourceIp: '192.0.2.5' } },
};
const ok = body => ({ status: 200, body });

test('private quota probe completes two leases without provider access and only intentionally replays operations', async () => {
  const leases = new Map(), calls = [];
  const probe = createAlphaQuotaProbe(async (op, fields) => {
    calls.push(op);
    assert.equal(fields.contractVersion, 2);
    assert.ok(!['usage', 'reservationMicros', 'costMicros'].some(key => Object.hasOwn(fields, key)));
    if (op === 'master') return ok({ enabled: true });
    if (op === 'verify') return fields.origin === origin && fields.cookie.endsWith('=fixture')
      ? ok({ verified: true }) : { status: 403 };
    if (op === 'acquire') {
      if (leases.has(fields.requestId)) return { status: 409 };
      leases.set(fields.requestId, 'acquired');
      return ok({ admitted: true, leaseId: fields.requestId, coach: 'scenario', environment: 'alpha', noRetry: true });
    }
    if (op === 'dispatch') {
      if (leases.get(fields.leaseId) !== 'acquired') return { status: 409 };
      leases.set(fields.leaseId, 'dispatched');
      return ok({ allowed: true, noRetry: true });
    }
    assert.equal(op, 'finish');
    if (leases.get(fields.leaseId) === 'finished') return { status: 409 };
    assert.equal(leases.get(fields.leaseId), fields.outcome === 'completed' ? 'dispatched' : 'acquired');
    leases.set(fields.leaseId, 'finished');
    return ok({ finished: true });
  });
  assert.deepEqual(await probe({}), { ok: false, checks: { context: false } });
  assert.equal(calls.length, 0);
  const receipt = await probe(event);
  assert.equal(receipt.ok, true);
  assert.equal(Object.keys(receipt.checks).length, 12);
  assert.ok(Object.values(receipt.checks).every(Boolean));
  assert.equal(leases.size, 2);
  assert.ok([...leases.values()].every(state => state === 'finished'));
});

test('Production probe rejects Alpha context and any Alpha lease before dispatch', async () => {
  const { createProductionQuotaProbe } = await import('./quota-production-probe.mjs');
  const calls = [];
  const probe = createProductionQuotaProbe(async (op, fields) => {
    calls.push(op);
    if (op === 'master') return ok({ enabled: true });
    if (op === 'verify') return fields.origin === 'https://www.engentlabs.com' && fields.cookie.endsWith('=fixture')
      ? ok({ verified: true }) : { status: 403 };
    assert.equal(op, 'acquire');
    return ok({ admitted: true, leaseId: fields.requestId, coach: 'scenario', environment: 'alpha', noRetry: true });
  });
  assert.deepEqual(await probe(event), { ok: false, checks: { context: false }, syntheticIngress: true });
  assert.equal(calls.length, 0);
  const result = await probe({ ...event, headers: { origin: 'https://www.engentlabs.com' } });
  assert.equal(result.ok, false);
  assert.equal(result.checks.not_dispatched_acquired, false);
  assert.deepEqual(calls, ['master', 'verify', 'verify', 'verify', 'acquire']);
});
