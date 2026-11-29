import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { JSDOM } from 'jsdom';

const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,ws:false}});
after(()=>server.close());

const {ResponseChart,findings}=await server.ssrLoadModule('/AnalysisPanels.jsx');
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

test('shared workspace and print narrative renders paragraphs and emphasis as safe text',()=>{
  const markup=make(AdvisorNarrative,{sections:[['Objectives','Compare **automation**.\n\nStart with *a pilot* and check <capacity>.']]});
  assert.equal(markup,'<article><h3>Objectives</h3><p>Compare <strong>automation</strong>.</p><p>Start with <em>a pilot</em> and check &lt;capacity&gt;.</p></article>');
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
      advisor:{sections:[['Human Judgment','Compare **automation**.\n\nTry *a pilot*.']]},actions:''});
    assert.match(printed,/Coordinated \+5.02M at 8.36%/);
    assert.match(printed,/<h3>Human Judgment<\/h3><p>Compare <strong>automation<\/strong>.<\/p><p>Try <em>a pilot<\/em>.<\/p>/);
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
