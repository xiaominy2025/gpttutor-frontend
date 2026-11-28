
import assert from 'node:assert/strict';
import test from 'node:test';
import { alphaCredentialParameter, handler } from './alpha-advisor-entry.mjs';
import { hostedAdvisorRoute } from './hosted-advisor.mjs';
import { simulationQuotaProvider } from './quota-provider.mjs';

test('Alpha prepares the provider with only its existing SecureString reference', async () => {
  assert.equal(alphaCredentialParameter, '/decisionnavigator-alpha/openai-api-key');
  let reads = 0;
  let requests = 0;
  let parameter = { Name: alphaCredentialParameter, Type: 'SecureString', Value: 'sk-' + 'fixture'.repeat(4) };
  const provider = simulationQuotaProvider({
    parameter: alphaCredentialParameter,
    ssm: { async send(command) {
      reads++;
      assert.deepEqual(command.input, { Name: alphaCredentialParameter, WithDecryption: true });
      return { Parameter: parameter };
    }},
    fetcher: async (url, request) => {
      requests++;
      assert.equal(url, 'https://api.openai.com/v1/responses');
      assert.equal(request.method, 'POST');
      return Response.json({ status: 'completed', output: [], usage: { input_tokens: 10, output_tokens: 0 } });
    },
  });
  const plan = await provider.plan([{ role: 'user', content: 'test' }], 640);
  assert.equal(reads, 0);
  assert.equal(plan.body.store, false);
  const dispatch = await provider.prepare(plan);
  assert.equal(reads, 1);
  assert.equal(requests, 0);
  assert.deepEqual((await dispatch()).reportedUsage, { inputTokens: 10, outputTokens: 0 });
  assert.equal(requests, 1);
  parameter = { ...parameter, Name: '/decisionnavigator-prod/openai-api-key' };
  await assert.rejects(provider.prepare(plan), /credential unavailable/);
  assert.equal(requests, 1);
});

test('Alpha entry is OFF unless explicitly enabled', async () => {
  const previous = process.env.SIMULATION_QUOTA_MODE;
  delete process.env.SIMULATION_QUOTA_MODE;
  try {
    const event = { version: '2.0', rawPath: hostedAdvisorRoute, routeKey: 'POST ' + hostedAdvisorRoute,
      requestContext: { apiId: '8qmgd1ghdi', stage: '$default', http: { method: 'POST' } } };
    assert.equal((await handler(event)).statusCode, 503);
  } finally {
    if (previous !== undefined) process.env.SIMULATION_QUOTA_MODE = previous;
  }
});
