import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Readable } from 'node:stream';
import { editingInput, readConsiderations, reasoningEvidence } from '../advisor-v0691.mjs';
import { advisorLocalPlugin } from '../advisor-server.mjs';
import { developmentFixtures } from './v066-cases.mjs';

const { facts, businessContext } = developmentFixtures.find(({ id }) => id === 'supplier');
const evidence = reasoningEvidence(facts, businessContext);
const ref = (name) => Object.keys(evidence.support).find((id) => evidence.support[id].name === name);
const draft = {
  challenge: 'Balance sourcing cost with the effort of qualifying another supplier.',
  insights: [
    { kind: 'interpretation', refs: [ref('userAlternative')], text: 'The alternative costs more in the reference case.' },
    { kind: 'tradeoff', refs: [ref('objective')], text: 'Compare the cost trade-off with supplier readiness.' },
    { kind: 'action', refs: [ref('sensitivity')], text: 'Check delivery data before changing the allocation.' },
  ],
};
const validate = (value) => readConsiderations(JSON.stringify(value), evidence, facts);

test('structured reasoning projects the referenced facts unchanged for a fixed editing input', () => {
  assert.deepEqual(validate(draft), draft);
  const fixed = editingInput(draft, evidence);
  assert.deepEqual(Object.keys(fixed.support), [ref('userAlternative'), ref('objective'), ref('sensitivity')]);
  assert.deepEqual(fixed.support[ref('userAlternative')].value.comparisons[1], ['Reference', 98, 105, 7, 'worsens']);
});

test('structured reasoning rejects fabricated references and a direct contradiction', () => {
  for (const [text, refs] of [
    ['A tested probe is available.', ['automaticProbe']],
    ['The alternative performs better in the adverse scenario.', [ref('userAlternative')]],
    ['The term is 8 months.', [ref('userAlternative')]],
  ]) {
    const modified = structuredClone(draft);
    Object.assign(modified.insights[0], { text, refs });
    assert.equal(validate(modified), null);
  }
});

test('local two-step flow retries malformed considerations once and caches only the final advice', async () => {
  let handler;
  const calls = [];
  const plugin = advisorLocalPlugin({ variant: 'two-step', enabled: true, credential: () => 'mock',
    openBudget: async () => ({
      snapshot: () => ({ inputTokens: calls.length, outputTokens: calls.length, spentMicros: calls.length }),
      async complete(input) {
        calls.push(JSON.parse(input[1].content));
        if (calls.length === 1) return 'Invalid';
        if (calls.length === 2) return JSON.stringify(draft);
        return 'Review costs and supplier readiness before changing the allocation. '.repeat(10);
      },
      async close() {},
    }),
  });
  plugin.configureServer({ middlewares: { use(fn) { handler = fn; } } });
  const host = '127.0.0.1:4321';
  async function invoke(url, method, headers) {
    const request = Object.assign(Readable.from([Buffer.from(JSON.stringify({ facts, businessContext }))]), {
      url, method, headers: { host, ...headers }, socket: { remoteAddress: '127.0.0.1' },
    });
    const result = {};
    await handler(request, {
      setHeader(name, value) { result[name] = value; },
      writeHead(status) { result.status = status; },
      end(value) { result.body = JSON.parse(value); },
    }, () => {});
    return result;
  }
  const first = await invoke('/', 'GET', { accept: 'text/html' });
  const headers = { cookie: first['Set-Cookie'].split(';')[0], origin: 'http://' + host, 'content-type': 'application/json' };
  const route = '/api/scenario/management-perspective';
  const response = await invoke(route, 'POST', headers);
  assert.equal(response.status, 200);
  assert.equal(response.body.architecture, 'two requests');
  assert.equal(response.body.considerations, undefined);
  assert.deepEqual(calls[2].considerations, draft);
  assert.equal((await invoke(route, 'POST', headers)).body.cached, true);
  assert.equal(calls.length, 3);
});
