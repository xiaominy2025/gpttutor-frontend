import assert from 'node:assert/strict';
import { test } from 'node:test';
import { achievableObjective, advisorEvidence, approximatePct, businessCondition, fmt, infeasibilityNote, pct, quantity } from './management.js';
import { analyze } from './analysis.js';
import { compileModel } from './model.js';
import { solveModel } from './solver.js';
import { validateAdvice } from './advisor-preview.js';

test('management display keeps significant digits, small slack and exact integer quantities',()=>{
  assert.deepEqual([59700389.1,3000087.6,359610.9,2640476.7].map(fmt),['59.7M','3.00M','360K','2.64M']);
  assert.equal(approximatePct(.010632),'≈1.1%');
  assert.equal(pct(.000001234),'0.000123%');
  assert.equal(fmt(.000000036),'3.60e-8');
  assert.equal(quantity(11847.000000000002,'integer'),'11,847');
  assert.equal(quantity(0.25,'integer'),'0.25');
});

test('business wording uses constraint semantics while preserving ambiguous labels',()=>{
  const upper=name=>({name,kind:'constraint',relation:'<='});
  assert.equal(businessCondition(upper('Direct labour person-hours')),'labor availability');
  assert.equal(businessCondition(upper('Units to manufacture')),'production capacity');
  assert.equal(businessCondition({...upper('Units to manufacture'),relation:'>='}),'Units to manufacture');
  assert.equal(businessCondition(upper('Total units')),'Total units');
  assert.equal(businessCondition(upper('Labor cost budget')),'Labor cost budget');
  assert.equal(achievableObjective('Total Profit','maximize'),'maximum achievable profit');
  assert.equal(achievableObjective('Operating Costs','minimize'),'minimum achievable operating costs');
});

test('infeasible original provides exact violations and no achievement comparison',async()=>{
  const ref=range=>({sheet:'Model',range});
  const model=compileModel([{name:'Model',cells:{A1:{value:6.5},A2:{value:4},B1:{formula:'A1+A2'},D1:{value:6},
    D2:{value:5},D3:{value:3.99989}}}],{
    direction:'maximize',objective:ref('B1'),variables:[{...ref('A1'),type:'integer',upper:ref('D2')},ref('A2')],
    constraints:[{name:'Capacity',left:ref('A1'),relation:'<=',right:ref('D1')},
      {name:'Exact delivery',left:ref('A2'),relation:'=',right:ref('D3')}],
  });
  const outcome=await solveModel(model);
  assert.equal(outcome.status,'optimal');
  const metrics=analyze(model,outcome);
  assert.equal(metrics.feasible,false);
  assert.equal(metrics.violations.length,4);
  assert.deepEqual(metrics.violations.map(item=>item.kind),['constraint','constraint','integrality','upper']);
  const note=infeasibilityNote(metrics);
  assert.match(note,/Capacity exceeded by 0.5/);
  assert.match(note,/Exact delivery missed by 0.00011/);
  assert.doesNotMatch(note,/10.5/);
  const evidence=advisorEvidence({model,outcome,metrics},null);
  assert.equal(evidence.originalCalculatedObjective,10.5);
  assert.equal(evidence.originalFeasible,false);
  assert.equal(evidence.improvement,null);
  assert.equal(evidence.optimalObjective,outcome.optimized.objective);
  assert.equal(evidence.violations[1].amount,Math.abs(4-3.99989));
});

test('Advisor inserts a verified, rounded outcome without accepting free-form amounts',()=>{
  const evidence={evidence:{originalFeasible:false,optimalObjective:59700389.1}};
  const text='Objectives\nPlan capacity.\nAnalysis\n{{bestOutcome}}\nHuman Judgment\nReview implementation cost.';
  assert.match(validateAdvice(text,evidence)[0][1],/59.7M/);
  assert.throws(()=>validateAdvice(text.replace('{{bestOutcome}}','60.7M is achievable.'),evidence),/evidence check/);
});
