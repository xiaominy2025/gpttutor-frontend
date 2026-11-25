import test from 'node:test';
import assert from 'node:assert/strict';
import { hostedScenarioAdvisor, scenarioAdvisorRoute } from './advisor-handler.mjs';

const origin = 'https://alpha.example.test';
const payload = { businessContext: '', facts: {
  objective: 'Contribution', format: '', direction: 'max', zeroIsMeaningful: false,
  reference: 'Planning', outcomes: [{ scenario: 'Planning', original: 45 }],
  decision: [{ variable: 'Capacity', original: 4, format: '' }],
  sensitivity: null, alternative: null,
} };
const request = (body = payload, requester = origin) => new Request(origin + scenarioAdvisorRoute, {
  method: 'POST', headers: { Origin: requester, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const draft = Array(9).fill('Review the commitment after checking demand, timing and operating feasibility.').join(' ');
const plan = { inputBound: 500, body: { model: 'gpt-6-luna', max_output_tokens: 640 } };
function fixture({ admission, ...overrides } = {}) {
  const admissions = [], settlements = [];
  let requests = 0;
  const handler = hostedScenarioAdvisor({
    origin,
    provider: {
      plan: async () => plan,
      prepare: async () => async () => {
        requests++;
        return { draft, inputTokens: 400, outputTokens: 90 };
      },
    },
    admission: {
      master: async () => true,
      verify: async () => true,
      admit: async entry => { admissions.push(entry); return entry.requestId; },
      dispatch: async () => true,
      settle: async entry => { settlements.push(entry); return true; },
      ...admission,
    },
    ...overrides,
  });
  return { handler, admissions, settlements, requests: () => requests };
}
test('explicit identical hosted submissions dispatch and settle independently', async () => {
  const { handler, admissions, settlements, requests } = fixture();
  const first = await handler(request(), '192.0.2.5');
  const second = await handler(request(), '192.0.2.5');
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.notEqual((await first.json()).requestId, (await second.json()).requestId);
  assert.equal(requests(), 2);
  assert.equal(admissions[0].sourceIp, '192.0.2.5');
  assert.equal(admissions[0].model, 'gpt-6-luna');
  assert.equal(admissions[0].requestBytes, Buffer.byteLength(JSON.stringify(plan.body)));
  assert.deepEqual(settlements.map(({ usage }) => usage), Array(2).fill({ input_tokens: 400, output_tokens: 90 }));
});
test('origin, actor, and wire validation fail before admission', async () => {
  const guest = fixture();
  assert.equal((await guest.handler(request(payload, 'https://elsewhere.invalid'))).status, 403);
  assert.equal((await guest.handler(request({ ...payload, managementActions: 'private' }))).status, 400);
  assert.equal(guest.admissions.length, 0);
  const noProof = fixture({ admission: { verify: async () => false } });
  assert.equal((await noProof.handler(request())).status, 401);
  assert.equal(noProof.requests(), 0);
});
test('shared master stop releases an undelivered admission with no provider charge', async () => {
  const { handler, settlements, requests } = fixture({ admission: { dispatch: async () => false } });
  assert.equal((await handler(request())).status, 503);
  assert.equal(requests(), 0);
  assert.equal(settlements[0].notDispatched, true);
});
test('ambiguous provider outcome retains admission and is never retried', async () => {
  let dispatches = 0;
  const { handler, admissions, settlements } = fixture({ provider: {
    plan: async () => plan,
    prepare: async () => async () => { dispatches++; throw Error('Unconfirmed usage'); },
  } });
  assert.equal((await handler(request())).status, 503);
  assert.equal(dispatches, 1);
  assert.equal(admissions.length, 1);
  assert.deepEqual(settlements, [{ leaseId: admissions[0].requestId, uncertain: true }]);
});

test('ambiguous dispatch gate never invokes provider or retries the gate', async () => {
  let gates = 0;
  const { handler, requests, settlements } = fixture({ admission: {
    dispatch: async () => { gates++; throw Error('Gate reply unavailable'); },
  } });
  assert.equal((await handler(request())).status, 503);
  assert.equal(gates, 1);
  assert.equal(requests(), 0);
  assert.deepEqual(settlements, []);
});

test('failed settlement returns 503 without releasing a narrative', async () => {
  const { handler, requests } = fixture({ admission: { settle: async () => false } });
  const response = await handler(request());
  assert.equal(requests(), 1);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).narrative, undefined);
});

test('a metered empty draft settles and returns the explicit validation 502', async () => {
  const { handler, settlements } = fixture({ provider: {
    plan: async () => plan,
    prepare: async () => async () => ({ draft: '', inputTokens: 400, outputTokens: 90 }),
  } });
  const response = await handler(request());
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {
    error: 'The Advisor reply could not be validated. Use Discover Insights or regenerate.',
  });
  assert.deepEqual(settlements.map(({ usage }) => usage), [{ input_tokens: 400, output_tokens: 90 }]);
});

test('reply rejection diagnostics expose only request ID, category and counts', async () => {
  for (const [text, reason, rule] of [
    ['', 'empty_draft', 'empty_draft'],
    ['Do not log this draft', 'invalid_shape', 'word_minimum'],
    [draft + ' Choose Planning as a management decision.', 'factual_contradiction', 'scenario_as_decision'],
  ]) {
    const diagnostics = [];
    const { handler, settlements, admissions } = fixture({
      reportRejected: entry => diagnostics.push(entry),
      provider: {
        plan: async () => plan,
        prepare: async () => async () => ({ draft: text, inputTokens: 400, outputTokens: 6 }),
      },
    });
    const response = await handler(request({ ...payload, businessContext: 'Private context' }), '192.0.2.4');
    assert.equal(response.status, 502);
    assert.equal(settlements.length, 1);
    assert.deepEqual(diagnostics, [{
      event: 'scenario_advisor_reply_rejected', requestId: admissions[0].requestId, reason,
      rules: [rule],
      characters: text.length, words: text ? text.split(/\s+/).length : 0, inputTokens: 400, outputTokens: 6,
    }]);
  }
});

test('quota-only lost completion acknowledgment releases a valid bounded reply only', async () => {
  for (const settle of [async () => false, async () => { throw Error('Lost reply'); }]) {
    const diagnostics = [];
    const { handler, requests, admissions } = fixture({
      admission: { completionAcknowledgmentRequired: false, settle },
      reportRejected: entry => diagnostics.push(entry),
    });
    const response = await handler(request());
    assert.equal(requests(), 1);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).narrative, draft);
    assert.deepEqual(diagnostics, [{
      event: 'scenario_advisor_finish_unconfirmed', requestId: admissions[0].requestId, reason: 'completion_ack',
    }]);
  }
  const { handler } = fixture({
    admission: { completionAcknowledgmentRequired: false, settle: async () => false },
    reportRejected: () => {},
    provider: {
      plan: async () => plan,
      prepare: async () => async () => ({ draft: '', inputTokens: 400, outputTokens: 90 }),
    },
  });
  assert.equal((await handler(request())).status, 502);
});
