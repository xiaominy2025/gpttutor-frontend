import test from 'node:test';
import assert from 'node:assert/strict';
import { bandRegions, comparisonValues, decisionSettings, economicTicks } from './decision-comparison.js';

test('teaching-style integer decisions preserve feasible increments and explicit endpoints', () => {
  const initial=decisionSettings(3,'General');
  assert.equal(initial.step,1);
  assert.deepEqual(comparisonValues({...initial,min:1.5,max:5.2,value:4},3),[2,3,4,5]);
  const outside=comparisonValues({...initial,min:10,max:15,value:12},3);
  assert.equal(outside.length,6);
  for(const required of [3,10,12,15]) assert.ok(outside.includes(required));
  assert.ok(outside.every(Number.isInteger));
});

test('continuous comparisons keep original and endpoints, changing only one representative', () => {
  const initial={...decisionSettings(.25,'0.00'),min:0,max:1,value:.25};
  const baseline=comparisonValues(initial,.25);
  const selected=comparisonValues({...initial,value:.91},.25);
  assert.equal(selected.length,6);
  for(const required of [0,.25,.91,1]) assert.ok(selected.includes(required));
  assert.equal(selected.filter(value=>!baseline.includes(value)).length,1);
  assert.deepEqual(comparisonValues(decisionSettings(0,'0'),0),[0]);
});

test('confidence fill is clipped at crossings when the mean leaves either side of the band', () => {
  const regions=bandRegions([{value:0,low:0,high:4,mean:-2},{value:4,low:0,high:4,mean:6}]);
  assert.deepEqual(regions.map(({value,split})=>[value,split]),[[0,0],[1,0],[3,4],[4,4]]);
  assert.ok(regions.every(({split,low,high})=>split>=low && split<=high));
  assert.deepEqual(bandRegions([{value:0,low:5,high:5,mean:8}]).map(({split})=>split),[5]);
});

test('economic comparison ticks use rounded in-range increments', () => {
  assert.deepEqual(economicTicks(-5_020_000,1_340_000),[-4_000_000,-2_000_000,0]);
  assert.deepEqual(economicTicks(90_000,112_000),[90_000,100_000,110_000]);
  assert.deepEqual(economicTicks(0,0),[0]);
});
