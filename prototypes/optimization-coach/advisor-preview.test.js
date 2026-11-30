import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Readable } from 'node:stream';
import { advisorInput, advisorOutput, validateAdvice } from './advisor-narrative.js';
import { advisorPreview } from './advisor-preview.js';
import { advisorFallback } from './management.js';
import { advisorFacts } from './advisor-facts.js';
import { cases } from './advisor-eval/cases.mjs';

const request=id=>cases.find(item=>item.id===id).request;
const draft=(analysis,human='Compare implementation costs before committing.')=>
  'Improve operations. '+analysis+'\n\n'+human;

test('normalizes headings, wrapping fences, marker emphasis, and paragraph breaks',()=>{
  const text='~~~markdown\n## **Objectives**\nImprove operations.\n\n**Analysis:**\n**{{bestOutcome}}**.\n\n### human judgment:\n*Compare implementation costs first.*\n~~~'.replaceAll('~~~','\x60\x60\x60');
  assert.deepEqual(validateAdvice(text,request('interacting')),[
    ['','Improve operations.\n\nUnder current constraints, the maximum achievable operating margin is 2.00M.\n\n*Compare implementation costs first.*'],
  ]);
});

test('matches each referenced amount and fraction to its own verified operating scenario',()=>{
  const e=request('interacting');
  const input=JSON.parse(advisorInput(e)[1].content);
  assert.equal(input.evidence.bestCoordinated,undefined);
  assert.ok(!Object.hasOwn(input.evidence,'originalCalculatedObjective'));
  assert.equal(input.factMarkers['{{jointLimits}}'],undefined);
  assert.match(input.factMarkers['{{comparison}}'],/coordinated/);
  assert.equal(input.economicAnchor,'{{comparison}}');
  assert.throws(()=>validateAdvice(draft('Evaluate both constraints.'),e,{requireEconomicAnchor:true}),{rule:'missing_economic_anchor'});
  assert.match(validateAdvice(draft(input.factMarkers['{{comparison}}']),e,{requireEconomicAnchor:true})[0][1],/400K.*100K/);
  assert.match(input.evidence.testedResponses.coordinated,/positive modeled gain.*Further improvement/);
  assert.match(validateAdvice(draft('{{comparison}}'),e)[0][1],/same 20%.*400K.*100K/);
  assert.throws(()=>validateAdvice(draft('{{comparison}} {{jointLimits}}'),e),{rule:'repeated_comparison'});
  assert.equal((validateAdvice(draft('{{oneLimit}} {{jointLimits}} {{comparison}}'),e)[0][1].match(/400K/g)??[]).length,1);
  assert.throws(()=>validateAdvice(draft('The coordinated trial did not show any gain.'),e),{rule:'denied_tested_gain'});
  assert.match(validateAdvice(draft(advisorFacts(e).jointLimits),e)[0][1],/400K/);
  assert.match(validateAdvice(draft(advisorFacts(e).bestOutcome.slice(0,-1)+'\nCompare both limits.'),e)[0][1],/2.00M\./);
  assert.match(validateAdvice(draft('The joint trial suggests an opportunity:\n{{jointLimits}}'),e)[0][1],/400K/);
  assert.match(validateAdvice(draft('{{jointLimits}}\nThe 20.0% trial covers both limits.'),e)[0][1],/That trial covers both limits/);
  assert.throws(()=>validateAdvice(draft('{{jointLimits}}\nThe 5% trial covers both limits.'),e),{rule:'unreferenced_quantity'});
  assert.match(validateAdvice(draft('{{originalFeasibility}} {{oneLimit}} {{jointLimits}}'),e)[0][1],
    /infeasible.*5%.*100K.*20%.*400K/);
  assert.throws(()=>validateAdvice(draft('Labor alone produces {{jointLimits}}'),e),{rule:'fact_reference'});
  assert.throws(()=>validateAdvice(draft('{{oneLimit}}'),request('unclear')),{rule:'fact_reference'});
  assert.throws(()=>validateAdvice(draft('Invest 400K in automation.'),e),{rule:'unreferenced_quantity'});
  assert.throws(()=>validateAdvice(draft('Automation will generate guaranteed savings.'),e),{rule:'unsupported_certainty'});
  assert.equal(validateAdvice(draft('A trial is not a guarantee that a lease will deliver the same gain.'),e).length,1);
});

test('local Simple LP acceptance keeps feasible profit separate from both relaxation gains',()=>{
  const local={direction:'maximize',objective:'Production profit',evidence:{
    originalFeasible:false,optimalObjective:59700389.1,classification:'multiple',
    violations:[{name:'Direct labor',relation:'<=',amount:2400}],
    illustrative:{name:'Direct labor'},coordinatedGroup:[{name:'Direct labor'},{name:'Production capacity'}],
    bestIndividual:{fraction:.0101246,gain:359610.9},bestCoordinated:{fraction:.08,gain:4800179.1},
  }};
  const [analysis]=validateAdvice(draft('{{originalFeasibility}} {{bestOutcome}} {{oneLimit}} {{jointLimits}}'),local);
  assert.match(analysis[1],/infeasible.*2.40K.*59.7M.*1.01%.*360K.*8%.*4.80M/);
  assert.throws(()=>validateAdvice(draft('{{currentPlanGain}}'),local),{rule:'fact_reference'});
});

test('rejects explicit feasibility and bottleneck contradictions, while allowing alternatives',()=>{
  const e=request('interacting');
  assert.throws(()=>validateAdvice(draft('The original plan is feasible.'),e),{rule:'original_feasibility'});
  assert.throws(()=>validateAdvice(draft('The original plan is infeasible.'),request('single')),{rule:'original_feasibility'});
  assert.throws(()=>validateAdvice(draft('Labor is the only bottleneck.'),e),{rule:'bottleneck_classification'});
  assert.throws(()=>validateAdvice(draft('Labor is a dominant bottleneck.'),request('unclear')),{rule:'bottleneck_classification'});
  assert.throws(()=>validateAdvice(draft('The Inspection requirement is the primary bottleneck.'),request('irrelevant-binding')),{rule:'unsupported_bottleneck'});
  assert.equal(validateAdvice(draft('Both limits can hold back gains.','Compare automation with an equipment upgrade and flexible staffing.'),e).length,1);
  assert.match(validateAdvice(draft('{{availableCapacity}}'),request('production-single'))[0][1],/About 30% of Line throughput remains unused/);
  assert.match(validateAdvice(draft('{{focusedOpportunity}}'),request('production-single'))[0][1],/30%.*8%.*320K/);
  assert.throws(()=>validateAdvice(draft('{{focusedOpportunity}} {{oneLimit}}'),request('production-single')),{rule:'repeated_opportunity'});
  assert.throws(()=>validateAdvice(draft('{{availableCapacity}}'),request('production-joint')),{rule:'fact_reference'});
  const normalized=validateAdvice('Focus on staff: the original schedule is not feasible. {{originalFeasibility}} '+
    'Consider modeled upside, not a guaranteed return: {{oneLimit}}',request('production-single'))[0][1];
  assert.match(normalized,/Focus on staff\. The original plan is infeasible/);
  assert.doesNotMatch(normalized,/original schedule is not feasible/);
  assert.match(normalized,/not a guaranteed return\. At 8% relaxation/);
  const flowing=validateAdvice('With feasibility restored, the operating baseline is {{bestOutcome}}. '+
    'Focus on assembly: the modeled result from improving that constraint alone is {{oneLimit}}. '+
    'The line has unused capacity {{availableCapacity}}, so assess assembly tooling.',request('production-single'))[0][1];
  assert.match(flowing,/maximum achievable production profit is 4.00M.*Focus on assembly\. At 8%.*About 30%.*Assess assembly tooling/);
});

test('provider output distinguishes malformed and acceptable messages',()=>{
  assert.throws(()=>advisorOutput({status:'incomplete'}),{category:'format'});
  assert.throws(()=>validateAdvice('## Unexpected heading\nAn incomplete response.',request('single')),{category:'format'});
  assert.equal(advisorOutput({status:'completed',output:[{type:'message',role:'assistant',content:[
    {type:'output_text',text:draft('{{bestOutcome}}')},
  ]}]}),draft('{{bestOutcome}}'));
});

test('a verified management summary works for all representative evidence types',()=>{
  for (const {request:e} of cases) assert.equal(advisorFallback(e).length,1);
  assert.match(advisorFallback(request('infeasible'))[0][1],/misses at least one requirement/);
  assert.match(advisorFallback(request('already-optimal'))[0][1],/already achieves/);
  assert.match(advisorFallback(request('interacting'))[0][1],/ease the limits together/);
  assert.match(advisorFallback(request('minimize'))[0][1],/Purchasing cost/);
});

test('local middleware separates configuration, network, format and factual outcomes',async t=>{
  const key=process.env.OPENAI_API_KEY;
  t.after(()=>{
    if (key===undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY=key;
  });
  async function send() {
    let middleware;
    advisorPreview().configureServer({middlewares:{use:fn=>{middleware=fn;}}});
    const host='localhost:45239';
    const socket={remoteAddress:'127.0.0.1'};
    let cookie;
    await middleware({method:'GET',url:'/',headers:{host,accept:'text/html'},socket},
      {setHeader:(_,value)=>{cookie=value.split(';')[0];}},()=>{});
    const data=request('single');
    const req=Object.assign(Readable.from([Buffer.from(JSON.stringify(data))]),{
      method:'POST',url:'/api/optimization/management-perspective',socket,
      headers:{host,origin:'http://'+host,cookie,'content-type':'application/json'},
    });
    let status,body;
    await middleware(req,{writeHead:code=>{status=code;},end:json=>{body=JSON.parse(json);}});
    return {status, ...body};
  }
  delete process.env.OPENAI_API_KEY;
  assert.equal((await send()).category,'configuration');
  process.env.OPENAI_API_KEY='synthetic-test-only';
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('Synthetic network failure');});
  assert.equal((await send()).category,'provider');
  fetch.mock.mockImplementation(async()=>({ok:true,json:async()=>({status:'incomplete'})}));
  assert.equal((await send()).category,'format');
  const message=text=>({ok:true,json:async()=>({status:'completed',output:[
    {type:'message',role:'assistant',content:[{type:'output_text',text}]},
  ]})});
  fetch.mock.mockImplementation(async()=>message(draft('The original plan is infeasible.')));
  assert.equal((await send()).category,'facts');
  fetch.mock.mockImplementation(async()=>message(draft('{{bestOutcome}}')));
  assert.match((await send()).sections[0][1],/100/);
});

test('repairs an omitted economic comparison only after validating the draft and original-plan state', () => {
  const base=request('interacting');
  const optimal={...base,evidence:{...base.evidence,originalFeasible:true,originalCalculatedObjective:2000000,improvement:0}};
  const suboptimal={...optimal,evidence:{...optimal.evidence,originalCalculatedObjective:1900000,improvement:100000}};
  const strict={requireEconomicAnchor:true,repairMissingAnchor:true};
  for (const [scenario,expected] of [
    [base,/original plan is infeasible/],
    [optimal,/already achieves the best/],
    [suboptimal,/optimization improved the modeled outcome/],
  ]) {
    const marker=scenario.evidence.originalFeasible ? '{{currentPlanGain}}' : '{{originalFeasibility}}';
    const advice=validateAdvice(draft(marker),scenario,strict)[0][1];
    assert.match(advice,expected);
    assert.match(advice,/same 20% tested relaxation.*400K.*100K/);
  }
  assert.throws(()=>validateAdvice(draft('The original plan is suboptimal.'),optimal,strict),{rule:'original_optimality'});
  assert.throws(()=>validateAdvice(draft('The original plan is already optimal.'),suboptimal,strict),{rule:'original_optimality'});
  assert.throws(()=>validateAdvice(draft('The original plan is feasible.'),base,strict),{rule:'original_feasibility'});
  assert.throws(()=>validateAdvice(draft('Gain will be 90%.'),optimal,strict),{rule:'unreferenced_quantity'});
  assert.throws(()=>validateAdvice(draft('{{jointLimits}}'),optimal,strict),{rule:'missing_economic_anchor'});
  const accepted=validateAdvice(draft('{{comparison}}'),optimal,strict)[0][1];
  assert.equal(accepted.match(/same 20%/g).length,1);
});

test('only verified planning-reference quantities are normalized',()=>{
  const base=request('already-optimal');
  const plan={...base,evidence:{...base.evidence,inventoryCarryover:true,planningQuarters:['Q1','Q2','Q3','Q4']}};
  const statement='Coordinate production across 4 quarters. Carry inventory from Q1 into Q2.';
  assert.throws(()=>validateAdvice(statement,base),{rule:'unreferenced_quantity',quantityKind:'period_reference'});
  assert.match(validateAdvice(statement,plan)[0][1],/across the planning horizon.*from the first quarter into the second quarter/);
  assert.match(validateAdvice('Use the 4-quarter planning horizon. {{bestOutcome}}',plan)[0][1],/Use the planning horizon.*100/);
  for (const [text,kind] of [
    ['Schedule production in Q5.','period_reference'],
    ['Plan across 3 quarters.','period_reference'],
    ['Plan in Q2.5.','period_reference'],
    ['Raise profit by 5% across 4 quarters.','currency_scale_or_percent'],
    ['Invest $4M in Q1.','currency_scale_or_percent'],
    ['Produce 400 units in Q2.','other_number'],
    ['Target an output of ٤٠٠ units in Q2.','other_number'],
    ['Use SKU-12 alongside Q1 inventory.','other_number'],
  ]) assert.throws(()=>validateAdvice(text,plan),{rule:'unreferenced_quantity',quantityKind:kind});
  assert.throws(()=>validateAdvice('Q1 labor is the only bottleneck.',{...plan,evidence:{...plan.evidence,classification:'multiple'}}),
    {rule:'bottleneck_classification'});
  assert.throws(()=>validateAdvice('The original plan is infeasible in Q1.',plan),{rule:'original_feasibility'});
});
