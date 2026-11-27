import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkbookEngine } from '../workbook-engine.js';
import { economicSensitivity, sensitivityPoints } from './economic-sensitivity.js';

const near = (value, expected, tolerance=1e-9) => assert.ok(Math.abs(value-expected) < tolerance, value+' differs from '+expected);
test('theoretical expected inputs and percentile endpoints agree with independent references', () => {
  const bounds={minimum:0,maximum:1};
  const cases=[
    ['uniform',bounds,[.5,.1,.9]],
    ['triangular',{...bounds,mode:.2},[.4,Math.sqrt(.02),1-Math.sqrt(.08)]],
    ['normal',{mean:2,standardDeviation:.5},[2,1.3592242172276998,2.6407757827723004]],
    ['pert',{...bounds,mode:.2},[.3,.08990213045924166,.545334050433582]],
    ['pert',{...bounds,mode:0},[1/6,.020851637639023212,.36904265551980675]],
  ];
  for (const [kind,parameters,expected] of cases) {
    const {mean,p10,p90}=sensitivityPoints({kind,parameters});
    [mean,p10,p90].forEach((value,i)=>near(value,expected[i]));
  }
});

test('threshold, sign and nonmonotonic endpoint cases preserve the workbook and reference', () => {
  const model = [{name:'Model',cells:{
    A1:{value:7}, B1:{value:2}, C1:{value:0}, D1:{value:3},
    A2:{formula:'MIN(A1,D1)*10-B1+C1*C1'},
  }}];
  const engine=createWorkbookEngine(model);
  const variable=(cell,minimum,maximum)=>({input:{sheet:'Model',cell},title:cell,key:cell,
    distribution:{kind:'uniform',parameters:{minimum,maximum}}});
  const output={sheet:'Model',cell:'A2'};
  const result=economicSensitivity(engine,[variable('A1',0,10),variable('B1',-1,1),variable('C1',-1,1)],output);
  assert.equal(result.reference,30);
  assert.deepEqual(result.curves.map(curve=>curve.variable.key),['A1','B1','C1']);
  near(result.curves[0].spread,20);
  assert.ok(result.curves[1].lowInput>result.curves[1].highInput);
  near(result.curves[2].spread,0);
  assert.ok(result.curves[2].min>result.reference);
  assert.equal(engine.run().get(output),28);
});
