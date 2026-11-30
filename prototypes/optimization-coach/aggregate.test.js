import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import createGlpk from 'glpk.js/node';
import { JSDOM } from 'jsdom';
import { compileModel } from './model.js';
import { solveModel } from './solver.js';
import { analyze, explore } from './analysis.js';
import { advisorEvidence } from './management.js';
import { advisorInput } from './advisor-narrative.js';
import { workbookInterpretation } from './workbook-interpretation.js';
import { readWorkbook } from './workbook.js';

globalThis.DOMParser = new JSDOM().window.DOMParser;
const folder = process.env.OPTIMIZATION_BENCHMARKS;

test('aggregate workbook matches an independent GLPK inventory-flow model', { skip: !folder }, async () => {
  const sheets = readWorkbook(readFileSync(folder + '/Aggregate planning with optimization.xlsx'));
  sheets.push({ name:'Planning assumptions',cells:{ B2:{ value:0 } } });
  const select = range => ({ sheet: 'Model', range });
  const pairs = [
    ['Production capacity', 'B64:E64', '<=', 'B66:E66'],
    ['Labor capacity', 'B71:E71', '<=', 'B73:E73'],
    ['Minimum inventory', 'B80:E81', '>=', 'B83:E84'],
    ['Maximum inventory', 'B80:E81', '<=', 'B86:E87'],
  ];
  const model = compileModel(sheets, {
    direction: 'maximize', objective: select('F112'),
    variables: [{ ...select('B62:E63'), type: 'integer', lower:{ sheet:'Planning assumptions',range:'B2' } }],
    constraints: pairs.map(([name, left, relation, right]) => ({ name, left: select(left), relation, right: select(right) })),
  });
  const actual = await solveModel(model);
  assert.equal(actual.status, 'optimal');

  const interpretation=workbookInterpretation(sheets,model,{sheet:'Model',cell:'F112'},'Total');
  assert.deepEqual(interpretation,{objective:'profit',inventoryCarryover:true,inventoryCarryingCost:true,quarters:['Q1','Q2','Q3','Q4']});
  const metrics=analyze(model,actual);
  const assessment=await explore(model,actual,metrics.rows,()=>assert.fail('candidate cap should prevent relaxation solves'));
  assert.equal(assessment.assessmentStatus,'candidate_limit');
  const prompt=JSON.parse(advisorInput({managementObjective:'How to plan production each quarter within constraints to maximize profit?',
    objective:interpretation.objective,direction:model.direction,evidence:advisorEvidence({model,outcome:actual,metrics,interpretation},assessment)})[1].content);
  assert.equal(prompt.evidence.planningRelationships.length,2);
  assert.match(prompt.evidence.assessmentLimitation,/economic significance has not been established/);
  assert.deepEqual(workbookInterpretation([{name:'Model',cells:{F112:{formula:'=F107-F102'}}}],model,
    {sheet:'Model',cell:'F112'},'Total'),{objective:'Total',inventoryCarryover:false,inventoryCarryingCost:false,quarters:[]});

  // Reference uses explicit production and ending-inventory variables.
  // All constants are read from the instructional inputs, never the compiled model.
  const glpk = await createGlpk();
  const { cells } = sheets.find(sheet => sheet.name === 'Model');
  const input = (row, q) => cells['BCDE'[q] + row].value;
  const term = (name, coef) => ({ name, coef });
  const row = (name, vars, type, lb, ub) => ({ name, vars, bnds: { type, lb, ub } });
  const production = (item, q) => 'p' + item + q;
  const inventory = (item, q) => 'i' + item + q;
  const objective = [];
  const subjectTo = [];
  const bounds = [];
  const generals = [];
  let fixedProfit = 0;

  for (let q = 0; q < 4; q++) {
    subjectTo.push(row('capacity' + q, [term(production(0, q), 1), term(production(1, q), 1)],
      glpk.GLP_UP, 0, input(39, q)));
    subjectTo.push(row('labor' + q, [term(production(0, q), input(17, q)), term(production(1, q), input(18, q))],
      glpk.GLP_UP, 0, input(43, q)));
    for (let item = 0; item < 2; item++) {
      const p = production(item, q);
      const i = inventory(item, q);
      const demand = input(5 + item, q);
      const unitCost = input(13 + item, q) + input(17 + item, q) * input(21 + item, q);
      const holding = input(33 + item, q) / 2;
      const beginning = q === 0 ? input(58 + item, 0) : 0;
      const flow = [term(p, 1), term(i, -1)];
      if (q > 0) flow.push(term(inventory(item, q - 1), 1));
      subjectTo.push(row('flow' + item + q, flow, glpk.GLP_FX, demand - beginning, demand - beginning));
      bounds.push({ name: i, type: glpk.GLP_DB, lb: input(48 + item, q), ub: input(51 + item, q) });
      generals.push(p);
      fixedProfit += demand * input(9 + item, q) - holding * beginning;
      objective.push(term(p, -unitCost), term(i, -holding - (q < 3 ? input(33 + item, q + 1) / 2 : 0)));
    }
  }
  const reference = glpk.solve({
    name: 'Independent inventory flow', objective: { name: 'contribution', direction: glpk.GLP_MAX, vars: objective },
    subjectTo, bounds, generals,
  }, { msglev: glpk.GLP_MSG_OFF });
  assert.equal(reference.result.status, glpk.GLP_OPT);
  assert.ok(Math.abs(actual.optimized.objective - (fixedProfit + reference.result.z)) < 1e-5,
    JSON.stringify({ actual: actual.optimized.objective, reference: fixedProfit + reference.result.z }));
  console.log('Aggregate plan objective:', actual.optimized.objective);
});
