import { holdoutWorkbook } from './holdout-fixture.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { compileModel } from './model.js';
import { solveModel } from './solver.js';
import { analyze, explore } from './analysis.js';
import { readWorkbook } from './workbook.js';
import { openProject, serializeProject } from './project.js';
import { advisorEvidence } from './management.js';
import { advisorFacts } from './advisor-facts.js';

globalThis.DOMParser = new JSDOM().window.DOMParser;
const folder = process.env.OPTIMIZATION_BENCHMARKS;
const select = (sheet, range) => ({ sheet, range });
const row = (sheet, left, relation, right) => ({
  name: left, left: select(sheet, left), relation,
  right: typeof right === 'number' ? right : select(sheet, right),
});
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-5, actual + ' != ' + expected);

test('project save and open preserve current narrative and historical sections',()=>{
  const book={name:'Example.xlsx',bytes:holdoutWorkbook()};
  const config={objective:[],variables:[],constraints:[]};
  const current=[['','Evaluate available capacity.\n\nStart with a pilot.']];
  const historical=[['Objectives','Plan.'],['Analysis','Compare.'],['Human Judgment','Decide.']];
  for (const advisor of [{sections:current},{previous:historical}]) {
    const restored=openProject(serializeProject(book,config,[],'Owner action',advisor,'Reduce cost'));
    assert.deepEqual(restored.previousAdvice,advisor.sections ?? advisor.previous);
    assert.equal(restored.actions,'Owner action');
    assert.equal(restored.managementObjective,'Reduce cost');
  }
});

test('two-variable benchmark matches an independently enumerated LP optimum', { skip: !folder }, async () => {
  const sheets = readWorkbook(readFileSync(folder + '/LP model.xlsx'));
  const tab = 'Practice (2)';
  const model = compileModel(sheets, {
    direction: 'maximize', objective: select(tab, 'D7'), variables: [{ ...select(tab, 'B4:C4'), lower: select(tab,'F12') }],
    constraints: [row(tab, 'D9:D11', '<=', 'F9:F11')],
  });
  const solution = await solveModel(model);
  assert.equal(solution.status, 'optimal');
  // First two capacity lines meet at (20, 80/3) and satisfy the third.
  // 5x + 6y equals (5/3)(2x + 3y) + (1/3)(5x + 3y).
  close(solution.optimized.objective, 260);
  close(solution.optimized.variables[0], 20);
  close(solution.optimized.variables[1], 80 / 3);
});

test('production benchmark matches an independent integer enumeration', { skip: !folder }, async () => {
  const sheets = readWorkbook(readFileSync(folder + '/Simple LP.xlsx'));
  const tab = 'Business model with LP Opt';
  const config = {
    direction: 'maximize', objective: select(tab, 'D32'),
    variables: [
      { ...select(tab, 'B20'), type: 'integer', lower: select(tab,'B14'), upper: select(tab,'B13') },
      { ...select(tab, 'C20'), type: 'integer', lower: select(tab,'C14'), upper: select(tab,'C13') },
    ],
    constraints: [row(tab, 'D20', '<=', 'G20'), row(tab, 'D24', '<=', 'G24')],
  };
  const model = compileModel(sheets,config);
  const solution = await solveModel(model);
  assert.equal(solution.status, 'optimal');
  function enumerate(capacity, hoursTimesTen, minimumA) {
    let best = -Infinity;
    for (let a = minimumA; a <= 15000; a++) {
      const b = Math.min(14000, capacity-a, Math.floor((hoursTimesTen-97*a)/110));
      if (b >= 9000) best = Math.max(best,2514.3*a+2709*b-300000);
    }
    return best;
  }
  const best = enumerate(23000,2376000,10000);
  close(solution.optimized.objective,best);
  const assessment = await explore(model,solution,analyze(model,solution).rows,solveModel);
  assert.equal(assessment.classification,'multiple');
  assert.equal(assessment.primary,null);
  assert.equal(assessment.illustrative.ref.cell,'D24');
  const labor=assessment.candidates.find(row=>row.ref.cell==='D24');
  const production=assessment.candidates.find(row=>row.ref.cell==='D20');
  close(labor.value,237598.9); close(labor.limit,237600); close(labor.slack,1.1);
  assert.equal(labor.binding,false); assert.equal(labor.practical,true);
  close(production.value,23000); close(production.slack,0);
  assert.ok(assessment.observed.upper<.011 && assessment.observed.lower>.009);
  assert.equal(assessment.response.at(-1).fraction,assessment.observed.upper);
  assert.equal(assessment.coordinatedObserved,null);
  close(assessment.testedBoundary,9.7/(2*237600)*2**12);
  assert.equal(assessment.coordinated.at(-1).fraction,.08);
  for (const point of assessment.coordinated) {
    const fraction=point.fraction;
    const capacity=Math.floor(23000*(1+fraction)+1e-7);
    const hours=2376000*(1+fraction)+1e-7;
    close(point.objective,enumerate(capacity,hours,10000));
    close(point.individualGain,enumerate(23000,hours,10000)-best);
  }
  assert.deepEqual(assessment.group.map(row=>row.ref.cell).sort(),['D20','D24']);
  assert.ok(assessment.omissionChecks.some(item=>item.row.kind==='lower' && item.row.ref.cell==='B20' && !item.retained));
  const facts=advisorFacts({objective:'Total profit',direction:model.direction,
    evidence:advisorEvidence({model,outcome:solution,metrics:analyze(model,solution)},assessment)});
  assert.match(facts.oneLimit,/1\.01%.*360K/);
  assert.match(facts.comparison,/same 8%.*modeled profit gain.*4\.80M.*versus 360K/);

  const sheet=sheets.find(item=>item.name===tab);
  sheet.cells.G20={value:33000};
  const expanded=compileModel(sheets,config);
  const expandedSolution=await solveModel(expanded);
  const trials=[];
  const single=await explore(expanded,expandedSolution,analyze(expanded,expandedSolution).rows,variant=>{
    trials.push(variant.constraints[1].rightForm.value);
    return solveModel(variant);
  });
  assert.equal(single.classification,'single',JSON.stringify({optimal:expandedSolution.optimized,
    candidates:single.candidates.map(r=>[r.kind,r.ref.cell,r.limit,r.slack]),
    economic:single.economic?.map(r=>[r.kind,r.ref.cell]), boundary:single.testedBoundary}));
  assert.equal(single.primary.ref.cell,'D24');
  assert.equal(single.observed,null);
  close(single.testedBoundary,assessment.testedBoundary);
  const endpoint=single.response.at(-1);
  assert.equal(endpoint.fraction,.08);
  assert.ok(trials.some(limit=>Math.abs(limit-237600*1.08)<1e-5));
  const singleBase=enumerate(33000,2376000,10000);
  close(expandedSolution.optimized.objective,singleBase);
  close(endpoint.gain,enumerate(33000,2376000*1.08,10000)-singleBase);
  console.log('Production chart gains at 8%:',endpoint.gain,assessment.coordinated.at(-1).gain);
});

test('different sheet layout supports cross-sheet mapping and rejects nonlinear dependencies', async () => {
  const sheet = 'Weekend plan';
  const input = "Shift's data";
  const sheets = readWorkbook(holdoutWorkbook());
  sheets.push({ name:'Limit assumptions', cells:{ B2:{ value:7 }, B3:{ value:0 } } });
  const config = {
    direction: 'minimize', objective: select(sheet, 'P18'),
    variables: [{ ...select(input, 'K89'), type: 'binary' }, { ...select(input, 'K90'), lower:select('Limit assumptions','B3') }],
    constraints: [{ name:'Coverage',left:select(sheet,'G31'),relation:'>=',right:select('Limit assumptions','B2') }],
  };
  const result = await solveModel(compileModel(sheets, config));
  assert.equal(result.status, 'optimal');
  // Binary 0 requires 7 hours (cost 35), while 1 requires 4 hours (cost 33).
  assert.deepEqual(result.optimized, { objective: 33, variables: [1, 4] });
  assert.throws(() => compileModel(sheets, { ...config, objective: select(sheet, 'P19') }), /P19.*Nonlinear/);
  assert.throws(() => compileModel(sheets, { ...config, constraints: [row(sheet, 'G32', '<=', 10)] }), /G32.*ABS/);
});

test('solver distinguishes infeasible and unbounded models', async () => {
  const tab = 'Inputs';
  const sheets = [{ name: tab, cells: { Z10: { value: 0 } } }];
  const base = { direction: 'maximize', objective: select(tab, 'Z10'), variables: [select(tab, 'Z10')] };
  assert.equal((await solveModel(compileModel(sheets, { ...base, constraints: [row(tab, 'Z10', '<=', -1)] }))).status, 'infeasible');
  assert.equal((await solveModel(compileModel(sheets, { ...base, constraints: [] }))).status, 'unbounded');
});

test('a single worksheet limit applies to every row in a constraint group', async () => {
  const tab = 'Shared limit';
  const sheets = [{ name: tab, cells: {
    B2: { value: 0 }, B3: { value: 0 }, D2: { value: 4 }, E2: { formula: 'SUM(B2:B3)' },
  } }];
  const model = compileModel(sheets, {
    direction: 'maximize', objective: select(tab, 'E2'), variables: [select(tab, 'B2:B3')],
    constraints: [row(tab, 'B2:B3', '<=', 'D2')],
  });
  assert.equal(model.constraints.length, 2);
  assert.equal((await solveModel(model)).optimized.objective, 8);
});

test('Simple LP uses linked lower and upper ranges with the same verified integer optimum', { skip: !folder }, async () => {
  const tab = 'Business model with LP Opt';
  const workbook = readWorkbook(readFileSync(folder + '/Simple LP.xlsx'));
  const model = compileModel(workbook,{
    direction:'maximize', objective:select(tab,'D32'),
    variables:[{...select(tab,'B20:C20'), type:'integer', lower:select(tab,'B14:C14'), upper:select(tab,'B13:C13')}],
    constraints:[row(tab,'D20','<=','G20'),row(tab,'D24','<=','G24')],
  });
  assert.deepEqual(model.variables.map(item=>[item.lower,item.upper]), [[10000,15000],[9000,14000]]);
  close((await solveModel(model)).optimized.objective, 59700389.1);
});

test('cross-sheet bounds broadcast, preserve fractional integer semantics and reject decision dependencies', async () => {
  const tab = 'Model';
  const sheets = [{name:tab,cells:{A1:{value:0},A2:{value:0},B1:{formula:'SUM(A1:A2)'}}},
    {name:'Limits',cells:{C2:{value:4.8},D2:{formula:'Model!A1+5'}}}];
  const config = { direction:'maximize', objective:select(tab,'B1'), constraints:[],
    variables:[{...select(tab,'A1:A2'),type:'integer',upper:select('Limits','C2')}] };
  const model=compileModel(sheets,config);
  assert.deepEqual((await solveModel(model)).optimized.variables,[4,4]);
  assert.throws(()=>compileModel(sheets,{...config,variables:[{...config.variables[0],upper:select('Limits','D2')}]}),
    /depends on a decision/);
});
