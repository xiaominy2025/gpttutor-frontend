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
function fixture(overrides = {}) {
  const admissions = [], settlements = [];
  let requests = 0;
  const handler = hostedScenarioAdvisor({
    origin, verifyActor: async () => 'verified-guest', masterAllows: async () => true,
    provider: {
      plan: async () => ({ inputBound: 500, reservation: 300 }),
      prepare: async () => async () => {
        requests++;
        return { draft, cost: 170, inputTokens: 400, outputTokens: 90 };
      },
    },
    ledger: {
      admit: async (entry) => { admissions.push(entry); return true; },
      settle: async (...entry) => { settlements.push(entry); return true; },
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
  assert.equal(admissions[0].coach, 'scenario');
  assert.deepEqual(settlements.map((entry) => entry[1]), [170, 170]);
});
test('origin, actor, and wire validation fail before admission', async () => {
  const guest = fixture();
  assert.equal((await guest.handler(request(payload, 'https://elsewhere.invalid'))).status, 403);
  assert.equal((await guest.handler(request({ ...payload, managementActions: 'private' }))).status, 400);
  assert.equal(guest.admissions.length, 0);
  const noProof = fixture({ verifyActor: async () => null });
  assert.equal((await noProof.handler(request())).status, 401);
  assert.equal(noProof.requests(), 0);
});
test('shared master stop releases an undelivered admission with no provider charge', async () => {
  let checks = 0;
  const { handler, settlements, requests } = fixture({ masterAllows: async () => ++checks === 1 });
  assert.equal((await handler(request())).status, 503);
  assert.equal(requests(), 0);
  assert.deepEqual(settlements[0].slice(1), [0, false]);
});
test('ambiguous provider outcome retains admission and is never retried', async () => {
  let dispatches = 0;
  const { handler, admissions, settlements } = fixture({ provider: {
    plan: async () => ({ inputBound: 500, reservation: 300 }),
    prepare: async () => async () => { dispatches++; throw Error('Unconfirmed usage'); },
  } });
  assert.equal((await handler(request())).status, 503);
  assert.equal(dispatches, 1);
  assert.equal(admissions.length, 1);
  assert.equal(settlements.length, 0);
});
