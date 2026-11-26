import test from 'node:test';
import assert from 'node:assert/strict';
import { histogram, likelihood, outcomeDomain, updateTarget } from './result-exploration.js';

test('histogram preserves counts and splits outcomes at the expected value', () => {
  const bins = histogram([-2,-1,0,0,1,2], 0);
  assert.equal(bins.filter(bin => bin.below).reduce((n,bin) => n+bin.count,0),2);
  assert.equal(bins.filter(bin => !bin.below).reduce((n,bin) => n+bin.count,0),4);
  assert.deepEqual(histogram([4,4,4],4).map(bin => bin.count),[3]);
  assert.equal(outcomeDomain(4,4).position(4),.5);
  assert.equal(outcomeDomain(-1e308,1e308).value(.5),0);
});

test('likelihood shares are complementary with ties on the upper side', () => {
  assert.deepEqual(likelihood([-2,0,0,2],0),{below:.25,atOrAbove:.75});
  assert.deepEqual(likelihood([4,4],4),{below:0,atOrAbove:1});
  assert.deepEqual(likelihood([4,4],5),{below:1,atOrAbove:0});
});

test('automatic target updates while a custom target survives only for the same output', () => {
  const auto = updateTarget({},'A1',[2,4]);
  assert.equal(auto.targetText,'3');
  assert.equal(updateTarget(auto,'A1',[4,6]).targetText,'5');
  const custom = {...auto,targetCustom:true,targetText:'77'};
  assert.equal(updateTarget(custom,'A1',[4,6]),custom);
  assert.equal(updateTarget(custom,'A2',[4,6]).targetText,'5');
});
