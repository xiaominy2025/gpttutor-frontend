import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { abuseControls } from './platform/abuse-controls.mjs';
import { optimizationQuotaAdmission } from './platform/optimization-quota-admission.mjs';
import { createPaidAiMasterGate } from './shared/paid-ai-master.mjs';
import { advisorOutputLimit } from '../advisor-narrative.js';

const now = () => 1_800_000_000_000;
const origin = 'https://d6owpirihdsus.cloudfront.net';
const route = '/internal/coaches/optimization/ai';
const role = 'arn:aws:sts::771049112957:assumed-role/optimization-alpha-runtime/provider-free-fixture';
const firstId = '01234567-89ab-4cde-8123-0123456789ab';
const secondId = '11234567-89ab-4cde-8123-0123456789ab';
const secret = 'provider-free-fixture-signing-secret';
const claims = 'A'.repeat(43) + '.' + (now() / 1000 + 120);
const signature = createHmac('sha256', secret).update('navigator-session#' + claims).digest('base64url');
const cookie = '__Host-engent-navigator=' + claims + '.' + signature;

test('private admission checks role and Guest proof, enforces concurrency and replay, and rechecks master at dispatch', async () => {
  const rows = new Map();
  const store = {
    get: async id => rows.get(id),
    transaction: async changes => {
      if (changes.some(({ id, previous }) => rows.get(id)?.version !== previous?.version)) return false;
      for (const { id, previous, value } of changes) rows.set(id, { ...value, version: (previous?.version ?? 0) + 1 });
      return true;
    },
    replace: async (id, version, value) => {
      if (rows.get(id)?.version !== version) return false;
      rows.set(id, { ...value, version: version + 1 });
      return true;
    },
  };
  let suspended = false;
  const master = createPaidAiMasterGate({ readState: async () => ({ suspended, revision: 1 }) });
  const handle = optimizationQuotaAdmission('alpha', {
    signingSecret: async () => secret, store, controls: abuseControls(store, { now }), master, now,
  });
  const invoke = (operation, fields, caller = role) => handle({
    rawPath: route, routeKey: 'POST ' + route,
    requestContext: { apiId: '8qmgd1ghdi', stage: '$default', http: { method: 'POST' }, authorizer: { iam: { userArn: caller } } },
    body: JSON.stringify({ operation, contractVersion: 2, ...fields }),
  });
  const request = { origin, cookie, sourceIp: '203.0.113.41', requestId: firstId, model: 'gpt-6-luna', requestBytes: 500, maxOutputTokens: advisorOutputLimit };
  assert.equal((await invoke('acquire', request, 'anonymous')).statusCode, 403);
  assert.equal((await invoke('acquire', { ...request, cookie: cookie + 'x' })).statusCode, 401);
  assert.equal((await invoke('acquire', request)).statusCode, 200);
  assert.equal((await invoke('acquire', request)).statusCode, 409);
  assert.equal((await invoke('acquire', { ...request, requestId: secondId })).statusCode, 429);
  suspended = true;
  assert.equal((await invoke('dispatch', { leaseId: firstId })).statusCode, 503);
  suspended = false;
  assert.equal((await invoke('dispatch', { leaseId: firstId })).statusCode, 200);
  assert.equal((await invoke('dispatch', { leaseId: firstId })).statusCode, 409);
  assert.equal((await invoke('finish', { leaseId: firstId, outcome: 'completed' })).statusCode, 200);
  assert.equal((await invoke('acquire', { ...request, requestId: secondId })).statusCode, 200);
});
