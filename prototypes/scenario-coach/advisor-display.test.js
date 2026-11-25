import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAdvisorText } from './advisor-display.js';
import { compactValue } from './analytical-display.js';

test('compacts explicit currencies and percentages without changing signs or bare numbers', () => {
  assert.equal(formatAdvisorText('From -$1,224,000 to (€652,800): $0.0 at 5.83%, 17 machines; $1.2M already.'),
    'From -$1.2M to (€653K): $0 at 5.8%, 17 machines; $1.2M already.');
  assert.equal(compactValue(0, '$#,##0.0'), '$0');
});

test('retains exact distinct amounts and rates when their compact forms collide', () => {
  const text = 'Compare $1,224,000 and $1,229,000 at 5.81% and 5.84%.';
  assert.equal(formatAdvisorText(text), text);
});
