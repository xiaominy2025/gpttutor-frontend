import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, explore } from './analysis.js';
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
  assert.ok(Math.abs(continuous.assessment.response.at(-1).gain-4)<1e-9);
  assert.equal(continuous.assessment.comparisons[0].gain,1);
  const integer=await check({type:'integer',constraints:[row('capacity','<=',19.5)]});
  assert.equal(integer.result.optimized.objective,38);
  assert.equal(integer.assessment.response[1].gain,0);
  assert.equal(integer.assessment.response[3].gain,2);
});
test('tied independent gains and jointly binding limits do not imply a unique bottleneck',async()=>{
  const sheets=[{name:'Model',cells:{A1:{value:0},A2:{value:0},B1:{formula:'SUM(A1:A2)'}}}];
  const tied=compileModel(sheets,{direction:'maximize',objective:ref('B1'),variables:[ref('A1:A2')],
    constraints:[row('first','<=',10),{...row('second','<=',10),left:ref('A2')}]});
  const answer=await solveModel(tied);
  assert.match((await explore(tied,answer,analyze(tied,answer).rows,solveModel)).reason,/comparable/);
  const joint=await check({constraints:[row('same A','<=',10),row('same B','<=',10)]});
  assert.equal(joint.metrics.rows.filter(item=>item.binding).length,2);
  assert.match(joint.assessment.reason,/No individual/);
});
test('minimization, infeasible original, unsupported recalculation and unsuitable limits',async()=>{
  const min=await check({direction:'minimize',constraints:[row('minimum','>=',10)]});
  assert.equal(min.metrics.feasible,false);
  assert.equal(min.result.optimized.objective,20);
  assert.ok(Math.abs(min.assessment.comparisons[0].gain-1)<1e-9);
  const fixed=await check({constraints:[row('equality','=',0),row('negative','>=',-2),row('zero','<=',0)]});
  assert.match(fixed.assessment.reason,/No positive/);
  const [calculated]=recalculate([{...sheet,cells:{...sheet.cells,A1:{value:3}}}]);
  assert.equal(calculated.cells.B1.value,6);
  assert.equal(calculated.cells.C1.value,'—');
  assert.match(calculated.cells.C1.recalculationError,/ABS/);
});
