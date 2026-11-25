import test from 'node:test';
import assert from 'node:assert/strict';
import { quotaAdvisor, quotaAdvisorRoute } from './quota-advisor-handler.mjs';
import { quotaAdmissionClient } from './quota-admission-client.mjs';
import { scenarioQuotaProvider } from './quota-provider.mjs';
import { alphaScenarioProvider } from './alpha-provider.mjs';

const proof = { origin: 'https://www.engentlabs.com', cookie: 'test-only', sourceIp: '192.0.2.12' };
const request = { ...proof, requestId: 'ae935aec-23de-4805-adf7-7a265b1e3765', model: 'gpt-6-luna',
  requestBytes: 512, maxOutputTokens: 640 };
const leaseId = request.requestId;

test('v2 sends exact non-financial wire fields and no usage or money', async () => {
  const seen = [];
  const client = quotaAdmissionClient({ environment: 'prod', async send(op, fields) {
    seen.push([op, fields]);
    const bodies = { dispatch: { allowed: true, noRetry: true },
      acquire: { admitted: true, leaseId, environment: 'prod', coach: 'scenario', noRetry: true }, finish: { finished: true } };
    return { status: 200, body: bodies[op] };
  } });
  assert.deepEqual(await client.acquire({ ...request, reservationMicros: 832 }), { leaseId });
  assert.equal(await client.dispatch({ leaseId }), true);
  for (const outcome of ['completed', 'not_dispatched', 'uncertain']) {
    assert.equal(await client.finish({ leaseId, outcome, usage: { input_tokens: 100 } }), true);
  }
  assert.deepEqual(seen, [
    ['acquire', { ...request, contractVersion: 2 }],
    ['dispatch', { leaseId, contractVersion: 2 }],
    ...['completed', 'not_dispatched', 'uncertain'].map(outcome => ['finish', { leaseId, outcome, contractVersion: 2 }]),
  ]);
});

test('v2 denies wrong environment, missing lease flags and ambiguous dispatch without retry', async () => {
  for (const override of [{ environment: 'alpha' }, { noRetry: false }, { leaseId: 'other' }]) {
    let tries = 0;
    const client = quotaAdmissionClient({ environment: 'prod', async send() {
      tries++;
      return { status: 200, body: { admitted: true, leaseId, environment: 'prod', coach: 'scenario', noRetry: true, ...override } };
    } });
    await assert.rejects(client.acquire(request), /unavailable/);
    assert.equal(tries, 1);
  }
  let attempts = 0;
  const client = quotaAdmissionClient({ environment: 'alpha', async send(op) {
    attempts++;
    if (op === 'acquire') return { status: 429 };
    throw Error('ambiguous reply');
  } });
  assert.deepEqual(await client.acquire(request), { denied: 429 });
  await assert.rejects(client.dispatch({ leaseId }), /ambiguous/);
  assert.equal(attempts, 2);
});

test('quota provider matches accepted request and extraction without computing cost', async () => {
  const parameter = '/decisionnavigator-prod/openai-api-key';
  const responses = [];
  const configuration = {
    parameter,
    ssm: { async send(command) {
      assert.deepEqual(command.input, { Name: parameter, WithDecryption: true });
      return { Parameter: { Name: parameter, Type: 'SecureString', Value: 'sk-fixture0123456789abcdef' } };
    } },
    async fetcher(url, options) {
      responses.push([url, JSON.parse(options.body)]);
      return Response.json({ status: 'completed', usage: { input_tokens: 45, output_tokens: 5 },
        output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Fixture advice.' }] }] });
    },
  };
  const original = alphaScenarioProvider(configuration);
  const quota = scenarioQuotaProvider(configuration);
  const input = [{ role: 'user', content: 'Fixture input.' }];
  const a = await original.plan(input, 640), b = await quota.plan(input, 640);
  assert.deepEqual(b, { body: a.body, inputBound: a.inputBound });
  const previous = await (await original.prepare(a))();
  const current = await (await quota.prepare(b))();
  assert.deepEqual(current, { draft: previous.draft, reportedUsage: { inputTokens: previous.inputTokens, outputTokens: previous.outputTokens } });
  assert.deepEqual(responses[0], responses[1]);
});

test('quota request runs acquire, dispatch and finish directly; optional usage cannot block a valid reply', async () => {
  const body = { businessContext: '', facts: {
    objective: 'Contribution', format: '', direction: 'max', zeroIsMeaningful: false,
    reference: 'Planning', outcomes: [{ scenario: 'Planning', original: 45 }],
    decision: [{ variable: 'Capacity', original: 4, format: '' }], sensitivity: null, alternative: null,
  } };
  const draft = Array(9).fill('Review the commitment after checking demand, timing and operating feasibility.').join(' ');
  for (const [reportedUsage, expected] of [[undefined, 200], [{ inputTokens: 501, outputTokens: 90 }, 503]]) {
    const calls = [];
    let lease;
    const handler = quotaAdvisor({
      origin: proof.origin,
      admission: {
        async acquire({ requestId }) { calls.push('acquire'); lease = requestId; return { leaseId: lease }; },
        async dispatch(fields) { calls.push('dispatch'); assert.deepEqual(fields, { leaseId: lease }); return true; },
        async finish(fields) {
          calls.push('finish');
          assert.deepEqual(fields, { leaseId: lease, outcome: 'completed' });
          throw Error('Lost acknowledgment');
        },
      },
      provider: {
        async plan() { return { inputBound: 500, body: { model: 'gpt-6-luna', max_output_tokens: 640 } }; },
        async prepare() { return async () => { calls.push('provider'); return { draft, reportedUsage }; }; },
      },
      report: () => {},
    });
    const response = await handler(new Request(proof.origin + quotaAdvisorRoute, {
      method: 'POST', headers: { Origin: proof.origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }), proof.sourceIp);
    assert.equal(response.status, expected);
    assert.deepEqual(calls, ['acquire', 'dispatch', 'provider', 'finish']);
  }
});
