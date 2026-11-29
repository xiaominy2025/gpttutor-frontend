import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, explore, relaxedModel } from './analysis.js';
import { compileModel, recalculate } from './model.js';
import { solveModel } from './solver.js';
const ref = range => ({sheet:'Model',range});
const row = (name,relation,right) => ({name,left:ref('A1'),relation,right});
const sheet = {name:'Model',cells:{A1:{value:0},B1:{formula:'2*A1'},C1:{formula:'ABS(A1)',value:99}}};
const model = ({constraints,direction='maximize',type='continuous',upper=Infinity}) =>
  compileModel([sheet],{direction,objective:ref('B1'),variables:[{...ref('A1'),type,upper}],constraints});
async function check(config) {
  const compiled=model(config);
  const result=await solveModel(compiled);
  const metrics=analyze(compiled,result);
  return {result,metrics,assessment:await explore(compiled,result,metrics.rows,solveModel)};
}
test('hand-verified continuous response and integer plateaus',async()=>{
  const continuous=await check({constraints:[row('capacity','<=',10)]});
  assert.equal(continuous.result.optimized.objective,20);
  assert.equal(continuous.assessment.primary.name,'capacity');
  const continuousEnd=continuous.assessment.response.at(-1);
  assert.equal(continuousEnd.fraction,.5);
  assert.ok(Math.abs(continuousEnd.gain-20*continuousEnd.fraction)<1e-9);
  const integer=await check({type:'integer',constraints:[row('capacity','<=',19.3)]});
  assert.equal(integer.result.optimized.objective,38);
  assert.equal(integer.assessment.response[1].gain,0);
  assert.ok(integer.assessment.response.some(point => point.gain === 2));
  for(const point of integer.assessment.response) assert.equal(point.gain,2*Math.floor(19.3*(1+point.fraction)+1e-9)-38);
});
test('tied independent gains and jointly binding limits do not imply a unique bottleneck',async()=>{
  const sheets=[{name:'Model',cells:{A1:{value:0},A2:{value:0},B1:{formula:'SUM(A1:A2)'}}}];
  const tied=compileModel(sheets,{direction:'maximize',objective:ref('B1'),variables:[ref('A1:A2')],
    constraints:[row('first','<=',10),{...row('second','<=',10),left:ref('A2')}]});
  const answer=await solveModel(tied);
  const comparable=await explore(tied,answer,analyze(tied,answer).rows,solveModel);
  assert.equal(comparable.classification,'multiple');
  assert.equal(comparable.primary,null);
  const end=comparable.coordinated.at(-1);
  assert.ok(Math.abs(end.gain-20*end.fraction)<1e-8);
  const joint=await check({constraints:[row('same A','<=',10),row('same B','<=',10)]});
  assert.equal(joint.metrics.rows.filter(item=>item.binding).length,2);
  assert.equal(joint.assessment.primary,null);
  assert.equal(joint.assessment.classification,'multiple');
  assert.ok(joint.assessment.diagnostics.every(item=>item.points.every(point=>point.gain===0)));
  const jointEnd=joint.assessment.coordinated.at(-1);
  assert.ok(Math.abs(jointEnd.gain-20*jointEnd.fraction)<1e-8);
});
test('minimization, infeasible original, unsupported recalculation and unsuitable limits',async()=>{
  const min=await check({direction:'minimize',constraints:[row('minimum','>=',10)]});
  assert.equal(min.metrics.feasible,false);
  assert.equal(min.result.optimized.objective,20);
  const end=min.assessment.response.at(-1);
  assert.ok(Math.abs(end.gain-20*end.fraction)<1e-9);
  const fixed=await check({constraints:[row('equality','=',0),row('negative','>=',-2),row('zero','<=',0)]});
  assert.match(fixed.assessment.reason,/no positive/);
  const [calculated]=recalculate([{...sheet,cells:{...sheet.cells,A1:{value:3}}}]);
  assert.equal(calculated.cells.B1.value,6);
  assert.equal(calculated.cells.C1.value,'—');
  assert.match(calculated.cells.C1.recalculationError,/ABS/);
});

test('a sequential limit narrows the individual chart and produces verified coordinated gain',async()=>{
  const compiled=model({constraints:[row('First limit','<=',100),row('Next limit','<=',101),row('Unrelated','>=',0)]});
  const result=await solveModel(compiled);
  const assessment=await explore(compiled,result,analyze(compiled,result).rows,solveModel);
  // Objective 2x: the first-only change stops at x=101; together the first limit scales from 100.
  assert.equal(result.optimized.objective,200);
  assert.equal(assessment.classification,'multiple');
  assert.equal(assessment.primary,null);
  assert.equal(assessment.illustrative.name,'First limit');
  assert.ok(assessment.observed.lower<.01 && assessment.observed.upper<.012);
  assert.ok(assessment.response.at(-1).fraction<.012);
  assert.ok(assessment.group.some(item=>item.name==='Next limit' && item.emerges));
  const paired=assessment.coordinated.at(-1);
  assert.equal(assessment.response.at(-1).fraction,assessment.observed.upper);
  assert.ok(Math.abs(paired.gain-200*paired.fraction)<1e-8);
  assert.equal(paired.individualGain,2);
  const changed=relaxedModel(compiled,assessment.group,paired.fraction);
  assert.equal(changed.constraints[2],compiled.constraints[2]);
  assert.equal(compiled.constraints[0].rightForm.value,100);
});

test('distinct economic limitations use a verified illustration without assigning priority',async()=>{
  const sheets=[{name:'Model',cells:{A1:{value:0},A2:{value:0},B1:{formula:'3*A1+2*A2'}}}];
  const compiled=compileModel(sheets,{direction:'maximize',objective:ref('B1'),variables:[ref('A1:A2')],
    constraints:[row('First','<=',10),{...row('Second','<=',5),left:ref('A2')}]});
  const result=await solveModel(compiled);
  const assessment=await explore(compiled,result,analyze(compiled,result).rows,solveModel);
  assert.equal(assessment.classification,'multiple');
  assert.equal(assessment.primary,null);
  assert.equal(assessment.illustrative.name,'First');
  const paired=assessment.coordinated.at(-1);
  assert.ok(Math.abs(paired.individualGain-30*paired.fraction)<1e-8);
  assert.ok(Math.abs(paired.gain-40*paired.fraction)<1e-8);
});

test('a single verified opportunity and a weak case are classified separately',async()=>{
  const single=await check({constraints:[row('capacity','<=',10)]});
  assert.equal(single.assessment.classification,'single');
  const weak=await check({constraints:[row('cap','<=',10),row('other cap','<=',10)],upper:10});
  assert.equal(weak.assessment.classification,'multiple');
  const unavailable=await check({constraints:[row('equality','=',10)]});
  assert.equal(unavailable.assessment.classification,'unclear');
});

test('an economically irrelevant binding constraint is not a bottleneck',async()=>{
  const sheets=[{name:'Model',cells:{A1:{value:0},A2:{value:0},B1:{formula:'A1'}}}];
  const compiled=compileModel(sheets,{direction:'maximize',objective:ref('B1'),variables:[ref('A1'),{...ref('A2'),lower:5}],
    constraints:[row('Useful capacity','<=',10),{...row('Irrelevant capacity','<=',5),left:ref('A2')}]});
  const result=await solveModel(compiled);
  const assessment=await explore(compiled,result,analyze(compiled,result).rows,solveModel);
  assert.equal(assessment.classification,'single');
  assert.ok(assessment.candidates.some(row=>row.name==='Irrelevant capacity' && row.binding));
  assert.deepEqual(assessment.economic.map(row=>row.name),['Useful capacity']);
});
