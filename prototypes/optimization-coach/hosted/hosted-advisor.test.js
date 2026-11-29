import test from 'node:test';
import assert from 'node:assert/strict';
import { createHostedAdvisor, hostedAdvisorRoute } from './hosted-advisor.mjs';

const origin = 'https://alpha.example.test';
const requestId = '01234567-89ab-4cde-8123-0123456789ab';
const event = {
  version: '2.0', rawPath: hostedAdvisorRoute, routeKey: 'POST ' + hostedAdvisorRoute,
  requestContext: { apiId: 'test-alpha', stage: '$default', http: { method: 'POST', sourceIp: '203.0.113.41' } },
  headers: { origin, 'content-type': 'application/json' },
  body: JSON.stringify({
    requestId, objective: 'Profit', direction: 'maximize',
    evidence: { originalFeasible: true, optimalObjective: 2, originalCalculatedObjective: 1 },
  }),
};

test('hosted Advisor checks route and origin before admission and never dispatches on denial', async () => {
  const calls = [];
  const handler = createHostedAdvisor({
    origin, apiId: 'test-alpha', enabled: () => true,
    provider: {
      plan: async (input, maxOutput) => ({
        body: { model: 'gpt-6-luna', input, max_output_tokens: maxOutput }, inputBound: 500,
      }),
      prepare: async () => assert.fail('Provider credentials must not be read before quota admission'),
    },
    admissionTransport: async (operation, fields) => {
      calls.push({ operation, fields });
      return { status: 401 };
    },
  });
  assert.equal((await handler({ ...event, rawPath: '/incorrect' })).statusCode, 404);
  assert.equal((await handler({ ...event, headers: { ...event.headers, origin: 'https://other.example.test' } })).statusCode, 403);
  assert.deepEqual(calls, []);
  assert.equal((await handler(event)).statusCode, 401);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].operation, 'acquire');
  assert.equal(calls[0].fields.requestId, requestId);
});

test('runtime OFF does not call admission or provider', async () => {
  const handler = createHostedAdvisor({ origin, apiId: 'test-alpha', enabled: () => false });
  assert.equal((await handler(event)).statusCode, 503);
});
