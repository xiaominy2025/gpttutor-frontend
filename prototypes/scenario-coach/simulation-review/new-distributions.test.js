import test from 'node:test';
import assert from 'node:assert/strict';
import { createRandom, createSampler, runSimulation } from './simulation-engine.js';
import { confirmDistribution, readParameter, resolvedDistribution } from './distributions.js';

function compareMoments(kind, parameters, expectedMean, expectedVariance) {
  const random = createRandom(44813);
  const sample = createSampler({kind,parameters},random);
  let sums=0, squares=0;
  const n=120000;
  for(let i=0;i<n;i++){
    const value=sample();
    assert.ok(value>=parameters.minimum && value<=parameters.maximum);
    sums+=value; squares+=value*value;
  }
  const mean=sums/n;
  assert.ok(Math.abs(mean-expectedMean)<.025, String(mean));
  assert.ok(Math.abs(squares/n-mean**2-expectedVariance)<.055);
}
test('Uniform agrees with the closed form mean, variance and bounds', () => {
  compareMoments('uniform',{minimum:2,maximum:8},5,3);
  assert.throws(() => confirmDistribution('uniform',{minimum:'2',maximum:'2'}),/Minimum/);
});
test('Beta-PERT weight four agrees with independent Beta moments for symmetric, asymmetric and endpoint modes', () => {
  for(const mode of [2,3,5,8]){
    const mean=(2+4*mode+8)/6;
    compareMoments('pert',{minimum:2,mode,maximum:8},mean,(mean-2)*(8-mean)/7);
  }
});
test('Mixed decisions remain reproducible and matched',()=>{
  const ref=cell=>({sheet:'Model',cell});
  const sheets=[{name:'Model',cells:{A1:{value:1},B1:{value:1},C1:{value:1},D1:{formula:'A1+B1+C1'}}}];
  const run={sheets, uncertainties:[
    {input:ref('A1'),distribution:{kind:'uniform',parameters:{minimum:0,maximum:1}}},
    {input:ref('B1'),distribution:{kind:'pert',parameters:{minimum:0,mode:1,maximum:3}}}],
    decision:ref('C1'),alternatives:[0,10],output:ref('D1'),draws:1000,seed:188};
  const result=runSimulation(run);
  assert.deepEqual(runSimulation(run),result);
  result.series[0].outcomes.forEach((value,i)=>assert.ok(Math.abs(result.series[1].outcomes[i]-value-10)<1e-12));
});
test('Parameter units and mapped updates preserve Excel decimals',()=>{
  assert.equal(readParameter('6%', 'percent'),.06);
  assert.equal(readParameter('.06','percent'),.06);
  assert.throws(()=>readParameter('6%','number'));
  const draft={kind:'uniform',parameters:{minimum:.01,maximum:.04},sources:{minimum:{sheet:'Input',cell:'B1'}}};
  assert.equal(resolvedDistribution(draft,()=>.03).parameters.minimum,.03);
  assert.throws(()=>resolvedDistribution(draft,()=>.07));
});
