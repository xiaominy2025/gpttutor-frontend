import test from 'node:test';
import assert from 'node:assert/strict';
import { alphaAdmissionTransport } from './alpha-admission-transport.mjs';

test('signs exactly one request to the private Alpha endpoint per operation', async () => {
  const calls = [];
  const send = alphaAdmissionTransport({
    credentials: { accessKeyId: 'TESTID', secretAccessKey: 'Test-only-secret', sessionToken: 'Test-session' },
    async fetcher(url, init) {
      calls.push({ url, init });
      throw Error('Unconfirmed gate response');
    },
  });
  await assert.rejects(send('dispatch', { leaseId: 'example' }), /Unconfirmed gate response/);
  assert.equal(calls.length, 1);
  const { url, init } = calls[0];
  assert.equal(url.href, 'https://8qmgd1ghdi.execute-api.us-east-1.amazonaws.com/internal/coaches/scenario/ai');
  assert.equal(init.redirect, 'error');
  assert.match(init.headers.authorization, /Credential=TESTID\/\d{8}\/us-east-1\/execute-api\/aws4_request/);
  assert.equal(init.headers['x-amz-security-token'], 'Test-session');
  assert.deepEqual(JSON.parse(init.body), { leaseId: 'example', operation: 'dispatch' });
});
