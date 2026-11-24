import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validAdvisorRequest } from '../advisor-server.mjs';
import { developmentFixtures } from './v066-cases.mjs';

test('development references cover all fixtures and the risk contrast keeps economics fixed', () => {
  const references = JSON.parse(readFileSync(new URL('v066-references.json', import.meta.url), 'utf8'));
  assert.equal(Object.keys(references).length, 13);
  assert.ok(references.capital);
  for (const { id, facts, businessContext } of developmentFixtures) {
    assert.ok(references[id]);
    assert.ok(validAdvisorRequest({ facts, businessContext }));
  }
  const pair = developmentFixtures.filter(({ id }) => id.startsWith('risk-'));
  assert.deepEqual(pair[0].facts, pair[1].facts);
  assert.notEqual(pair[0].businessContext, pair[1].businessContext);
});

test('reserved validation fixture has the original seal', () => {
  const fixture = readFileSync(new URL('v066-holdout.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(createHash('sha256').update(fixture).digest('hex'),
    'e21f2e145416eb8066d8d7d7de3003adfbff6bfa916d2e73e651bbadc59597c5');
});
