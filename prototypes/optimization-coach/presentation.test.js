import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { JSDOM } from 'jsdom';
import { validateAdvice } from './advisor-narrative.js';
import { cases } from './advisor-eval/cases.mjs';

const server=await createServer({configFile:false,css:{postcss:{plugins:[]}},optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,ws:false}});
after(()=>server.close());

const {ResponseChart,findings,ConstraintCards,BottleneckAssessment,bottleneckSummary,opportunity:bottleneckOpportunity}=await server.ssrLoadModule('/AnalysisPanels.jsx');
const {default:AdvisorNarrative}=await server.ssrLoadModule('/AdvisorNarrative.jsx');
const {default:Worksheet}=await server.ssrLoadModule('/Worksheet.jsx');
const {printReport}=await server.ssrLoadModule('/exports.jsx');
const make=(component,props)=>renderToStaticMarkup(React.createElement(component,props));
const labor={name:'Direct labor',ref:{sheet:'Model',cell:'A1'}};
const output={name:'Total units',ref:{sheet:'Model',cell:'B1'}};
const assessment={
  classification:'multiple', economic:[labor,output], illustrative:labor, group:[labor,output],
  observed:{upper:.0101246},
  response:[{fraction:0,gain:0},{fraction:.0101246,gain:359610.9}],
  coordinated:[{fraction:0,gain:0,individualGain:0},{fraction:.0101246,gain:461321,individualGain:359610.9},
    {fraction:.0836094,gain:5016654,individualGain:359610.9}],
};

test('round chart ticks keep sample coordinates, endpoint gains, and matched comparison',()=>{
  const markup=make(ResponseChart,{assessment,discrete:true});
  for (const label of ['0%','2%','4%','6%','8%','1M','2M','3M','4M','5M']) assert.ok(markup.includes('>'+label+'</text>'),label);
  assert.ok(markup.includes('Individual +360K at 1.01%'));
  assert.ok(markup.includes('Coordinated +5.02M at 8.36%'));
  assert.ok(markup.includes('80,134 '+(80+345*.0101246/.0836094)+','+(134-94*359610.9/5016654)));
  assert.ok(markup.includes('<polygon'));
  assert.ok(markup.includes('Direct labor, Total units'));
  assert.ok(markup.includes('Further coordinated improvement may be possible.'));
  const single=make(ResponseChart,{assessment:{...assessment,coordinated:[]}});
  assert.ok(single.includes('Individual +360K at 1.01%'));
  assert.doesNotMatch(single,/<polygon|Further coordinated/);
});

test('insights communicate tested gain and the interaction of limits',()=>{
  const notes=findings({direction:'maximize'},{baseline:{objective:50000000},optimized:{objective:59700389}},
    {feasible:true},assessment);
  assert.equal(notes.length,3);
  assert.match(notes[1],/Direct labor and Total units limit performance together/);
  assert.match(notes[2],/1.01%.*360K.*8.36%.*5.02M/);
  assert.doesNotMatch(notes.join(' '),/experiment|observed endpoint/);
});

test('constraint order and semantic color preserve actual usage and decision bounds',()=>{
  const condition=(item,index,value,limit,binding=false)=>({...item,kind:'constraint',index,value,limit,
    slack:limit-value,binding,utilization:value/limit,relation:'<='});
  const production=condition(output,0,23288,33000);
  const near=condition({name:'Inspection minimum',ref:{sheet:'Model',cell:'C1'}},2,10,10,true);
  const staff=condition(labor,1,237598.9,237600);
  const low={name:'Minimum',ref:{sheet:'Model',cell:'D1'},kind:'lower',index:0,value:3,limit:1,slack:2};
  const high={...low,name:'Maximum',kind:'upper',limit:5};
  const metrics={feasible:true,rows:[production,staff,near,low,high]};
  const single={classification:'single',primary:staff,economic:[staff],candidates:[staff]};
  const html=make(ConstraintCards,{metrics,assessment:single,primary:'Model',variableLabels:['Custom plan']});
  const doc=new JSDOM(html).window.document;
  const cards=[...doc.querySelectorAll('article')];
  assert.deepEqual(cards.map(card=>card.dataset.conditionTone),['bottleneck','neutral','available','neutral']);
  assert.match(cards[0].textContent,/Direct labor.*Bottleneck/);
  assert.equal(cards[2].querySelector('meter').value,23288/33000);
  assert.match(cards[3].textContent,/Custom plan.*Min 1.*3 optimal.*Max 5/);
  assert.ok(cards[3].querySelector('.bound-track span').getAttribute('style').includes('50%'));
  const joint=make(ConstraintCards,{metrics,assessment:{economic:[staff,production]},primary:'Model'});
  assert.deepEqual([...new JSDOM(joint).window.document.querySelectorAll('article')].map(card=>card.dataset.conditionTone),
    ['bottleneck','bottleneck','neutral','neutral']);
  const notes=findings({direction:'maximize'},{baseline:{objective:50},optimized:{objective:60}},metrics,single,'profit');
  assert.match(notes[0],/achievable profit is 60/);
  assert.match(notes[1],/About 29% of Total units remains unused.*Improving Direct labor/);
});

test('new narrative has no headings, and historical sections remain readable',()=>{
  const markup=make(AdvisorNarrative,{sections:[['','Compare **automation**.\n\nStart with *a pilot* and check <capacity>.']]});
  assert.equal(markup,'<article><p>Compare <strong>automation</strong>.</p><p>Start with <em>a pilot</em> and check &lt;capacity&gt;.</p></article>');
  assert.match(make(AdvisorNarrative,{sections:[['Objectives','Preserve history.']]}),/<h3>Objectives<\/h3>/);
});

test('Advisor rendering expands only the selected comparison and preserves advice paragraphs',()=>{
  const request=cases.find(item=>item.id==='production-joint').request;
  const draft='Test a combined improvement before buying capacity. {{comparison}}\n\nMeasure saleable output and profit before expanding.';
  const sections=validateAdvice(draft,request);
  const markup=make(AdvisorNarrative,{sections});
  assert.equal((markup.match(/<p>/g) ?? []).length,2);
  assert.equal((markup.match(/320K/g) ?? []).length,1);
  assert.match(markup,/versus 40.0K/);
  assert.doesNotMatch(markup,/\{\{|4.00M|<h3>/);
});

test('both worksheet views use three semantic roles, and every optimized decision is emphasized',()=>{
  const props={sheets:[{name:'Model',rowCount:1,colCount:2,cells:{A1:{value:5},B1:{value:8}}}],
    shown:true,viewAvailable:true,highlights:[],roles:new Map([
      ['["Model","A1"]',['decision']],['["Model","B1"]',['decision']],
    ])};
  const original=make(Worksheet,props);
  const optimized=make(Worksheet,{...props,readOnly:true});
  assert.match(original,/aria-pressed="true">Original/);
  assert.match(optimized,/aria-pressed="true">Optimized/);
  for (const view of [original,optimized]) {
    assert.match(view,/Decision variable.*Objective.*Constraint \/ Limit/);
    assert.doesNotMatch(view,/Changed from original/);
  }
  assert.doesNotMatch(original,/data-optimized-decision/);
  for (const cell of ['A1','B1']) assert.ok(optimized.includes('data-cell="'+cell+'" data-model-role="decision" data-optimized-decision="true"'));
});

test('PDF print document uses the same chart, narrative semantics and insights',async()=>{
  const dom=new JSDOM();
  const {window}=dom;
  const {document}=window;
  Object.assign(globalThis,{window,document});
  const append=document.body.append.bind(document.body);
  let printed;
  document.body.append=frame=>{
    append(frame);
    Object.defineProperty(frame.contentDocument,'fonts',{value:{ready:Promise.resolve()}});
    frame.contentWindow.print=()=>{
      printed=frame.contentDocument.body.innerHTML;
      frame.contentWindow.dispatchEvent(new frame.contentWindow.Event('afterprint'));
    };
  };
  const result={
    model:{direction:'maximize',variables:[]}, outcome:{status:'optimal',baseline:{objective:50},optimized:{objective:60}},
    metrics:{feasible:true,rows:[],violations:[]},objectiveLabel:'Profit',objectiveRef:{sheet:'Model',cell:'C1'},variableLabels:[],
  };
  try {
    await printReport({book:{name:'Example.xlsx'},result,assessment:{...assessment,economic:[]},
      advisor:{sections:[['','Compare **automation**.\n\nTry *a pilot*.']]},actions:''});
    assert.match(printed,/Coordinated \+5.02M at 8.36%/);
    assert.match(printed,/<article><p>Compare <strong>automation<\/strong>.<\/p><p>Try <em>a pilot<\/em>.<\/p>/);
    assert.doesNotMatch(printed,/\*\*automation\*\*/);
    await printReport({book:{name:'Example.xlsx'},result,assessment:{...assessment,economic:[]},
      advisor:{fallback:[['Human Judgment','Evaluate options.']]},actions:'Review feasibility.'});
    assert.match(printed,/Management summary \(non-AI fallback\).*Evaluate options/);
    assert.doesNotMatch(printed,/AI Management Advisor/);
  } finally {
    dom.window.close();
    delete globalThis.document;
    delete globalThis.window;
  }
});

test('inconclusive-bottleneck presentation separates operating limits from verified gains',()=>{
  const assessment={classification:'unclear',assessmentStatus:'candidate_limit',
    candidates:[{kind:'constraint',name:'Production capacity'},{kind:'constraint',name:'Minimum inventory'}]};
  const model={direction:'maximize'};
  const outcome={baseline:{objective:64726412},optimized:{objective:64726412}};
  const heading=make(BottleneckAssessment,{assessment,primary:'Model'});
  const summary=bottleneckSummary(assessment);
  const insights=findings(model,outcome,{feasible:true},assessment,'profit');
  const opportunity=bottleneckOpportunity(assessment);
  assert.match(heading,/Further bottleneck assessment recommended/);
  assert.match(summary,/cannot reliably establish their individual economic significance/);
  assert.match(insights[0],/maximum achievable profit is 64\.7M.*already achieves the optimum/);
  assert.match(insights[1],/High utilization alone/);
  assert.match(insights[2],/potential upside is still unknown/);
  assert.match(opportunity,/production capacity and minimum inventory as candidates/);
  assert.match(make(BottleneckAssessment,{assessment:{classification:'unclear',assessmentStatus:'no_verified_gain'}}),
    /No economic bottleneck verified/);
});

test('pairs fixed worksheet constraints by qualified cell and retains each original bound',()=>{
  const ref=(sheet,cell)=>({sheet,cell});
  const pair=(sheet,index,value,min=200,max=1000)=>[
    {kind:'constraint',name:'Minimum inventory',ref:ref(sheet,'B80'),right:ref(sheet,'B83'),index,relation:'>=',
      fixed:true,limit:min,value,slack:value-min,binding:value===min},
    {kind:'constraint',name:'Maximum inventory',ref:ref(sheet,'B80'),right:ref(sheet,'B86'),index:index+1,relation:'<=',
      fixed:true,limit:max,value,slack:max-value,binding:value===max,utilization:value/max},
  ];
  const [lower,upper]=pair('Model',0,200);
  const cap=pair('Capacity',2,1000);
  const inside=pair('Warehouse',4,600);
  const equal=pair('Fixed',6,200,200,200);
  const rows=[lower,...cap,...inside,...equal,upper];
  const html=make(ConstraintCards,{metrics:{rows},assessment:{economic:[lower]},primary:'Model'});
  const cards=[...new JSDOM(html).window.document.querySelectorAll('.constraint-card')];
  assert.equal(cards.length,4);
  assert.equal(cards[0].dataset.conditionTone,'bottleneck');
  assert.match(cards[0].textContent,/inventoryModel!B80At minimum/);
  assert.match(cards[0].textContent,/Above minimum 0.*Below maximum 800.*Verified bottleneck: minimum/);
  assert.match(cards[0].textContent,/Model!B83.*Model!B86/);
  assert.equal(cards[1].dataset.conditionTone,'neutral');
  assert.match(cards[1].textContent,/Capacity!B80At maximum/);
  const warehouse=cards.find(card=>card.textContent.includes('Warehouse!B80'));
  assert.equal(warehouse.dataset.conditionTone,'available');
  assert.match(warehouse.textContent,/Warehouse!B80Within limits/);
  assert.equal(warehouse.querySelector('.bound-track span').style.left,'50%');
  const fixed=cards.find(card=>card.textContent.includes('Fixed!B80'));
  assert.match(fixed.textContent,/At minimum and maximum/);
  assert.equal(fixed.querySelector('.bound-track'),null);
  const sameCell=(items)=>new JSDOM(make(ConstraintCards,{metrics:{rows:items},primary:'Model'}))
    .window.document.querySelectorAll('.constraint-card').length;
  assert.equal(sameCell([lower,upper,{...lower,index:8,limit:100}]),3);
  assert.equal(sameCell([lower,{...upper,fixed:false}]),2);
  assert.equal(sameCell([lower,{...upper,ref:ref('Other','B80')}]),2);
  assert.equal(sameCell([lower,{...upper,relation:'='}]),2);
  assert.equal(sameCell([lower,{...upper,limit:100}]),2);
  assert.equal(new JSDOM(make(ConstraintCards,{metrics:{rows},combineConstraints:false})).window.document
    .querySelectorAll('.constraint-card').length,8);
});
