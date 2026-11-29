import assert from 'node:assert/strict';
import test from 'node:test';
import { formatMappingReferences, parseMappingReferences } from './mapping-references.js';

const sheets = [{ name: 'Model' }, { name: "Cost, owner's plan" }];

test('round-trips ranges and sheet-qualified disjoint cells', () => {
  const range = parseMappingReferences('$b$3:$a$2', 'Model', sheets);
  assert.deepEqual(range.map(ref => ref.cell), ['A2', 'B2', 'A3', 'B3']);
  assert.equal(formatMappingReferences(range, 'Model'), 'A2:B3');
  const disjoint = "C2, 'Cost, owner''s plan'!B3, A2";
  assert.equal(formatMappingReferences(parseMappingReferences(disjoint, 'Model', sheets), 'Model'), disjoint);
  assert.equal(formatMappingReferences(range, sheets[1].name), "'Model'!A2:B3");
});

test('rejects overlapping, oversized, unknown and malformed selections', () => {
  for (const [draft, reason] of [
    ['A1:A2, A2', /distinct/], ['A1:Z500', /500/], ['A1048577', /bounds/],
    ['Other!A1', /Unknown worksheet/], ['A1,,A2', /separated by commas/],
  ]) assert.throws(() => parseMappingReferences(draft, 'Model', sheets), reason);
});
