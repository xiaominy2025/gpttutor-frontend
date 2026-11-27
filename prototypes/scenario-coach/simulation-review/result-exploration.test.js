import test from 'node:test';
import assert from 'node:assert/strict';
import { histogram, likelihood, outcomeDomain, probabilityTicks, updateTarget } from './result-exploration.js';
import { economicDisplay, probabilityDisplay } from './presentation.js';

test('histogram preserves counts and splits outcomes at the expected value', () => {
  const bins = histogram([-2,-1,0,0,1,2], 0);
  assert.equal(bins.reduce((n,bin) => n+bin.below,0),2);
  assert.equal(bins.reduce((n,bin) => n+bin.count-bin.below,0),4);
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

test('equal-width histogram probabilities and scales stay fixed as reference changes', () => {
  const outcomes=[0,1,1,2,3,4,4];
  const expected=histogram(outcomes,1).map(({start,end,count})=>[start,end,count]);
  for (const target of [1,2.75,4,5]) {
    const bins=histogram(outcomes,target);
    assert.deepEqual(bins.map(({start,end,count})=>[start,end,count]),expected);
    assert.equal(bins.reduce((sum,bin)=>sum+bin.count,0),outcomes.length);
    assert.equal(bins.reduce((sum,bin)=>sum+bin.below,0),outcomes.filter(value=>value<target).length);
  }
  for (const peak of [7.3,30,60,100]) {
    const ticks=probabilityTicks(peak);
    assert.ok(ticks.length>=3 && ticks.length<=5 && ticks[0]===0 && ticks.at(-1)>=peak);
  }
});

test('economic presentation follows the compact examples and keeps nonzero tails visible', () => {
  assert.deepEqual([1.0023,10.023,100.23,1000.23,75963,767388,1273381].map(value=>economicDisplay(value)),
    ['1.00','10.0','100','1.00K','76.0K','767K','1.27M']);
  assert.equal(economicDisplay(999999,'$#,##0'),'$1.00M');
  assert.equal(economicDisplay(1000000,'$#,##0'),'$1.00M');
  assert.equal(economicDisplay(-767388,'$#,##0'),'−$767K');
  assert.equal(economicDisplay(.02023,'0%'),'2.02%');
  assert.equal(economicDisplay(767388.497,'',false),'767,388');
  assert.equal(probabilityDisplay(.001),'<1%');
  assert.equal(probabilityDisplay(.999),'>99%');
});
