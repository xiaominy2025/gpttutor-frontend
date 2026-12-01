import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { zipSync } from 'fflate';
import { buildWorkbookExport } from './workbook-export.js';
import { downloadProject } from './local-project-save.js';
import { address, improvement, rowName } from './analysis.js';
import { BottleneckAssessment, bottleneckSummary, ConstraintCards, findings, opportunity, ResponseChart } from './AnalysisPanels.jsx';
import { fmt, infeasibilityNote, quantity, sameValue } from './management.js';
import { recalculate } from './model.js';
import AdvisorNarrative from './AdvisorNarrative.jsx';
import constraintColors from './constraint-colors.css?raw';

function reportTables({ result, assessment, primary }) {
  const { model, outcome, metrics, objectiveLabel, variableLabels } = result;
  const optimum = outcome.optimized;
  const decisions = [['Decision variable','Reference','Type','Original','Optimized','Change'], ...model.variables.map((item,i) =>
    [variableLabels[i] || address(item,primary),address(item,primary),item.type,item.original,optimum.variables[i],optimum.variables[i]-item.original])];
  const constraints = [['Condition','Limit source','Relationship','Model value','Limit','Slack or surplus','Status','Utilization'],
    ...metrics.rows.map(row => [rowName(row,primary),row.source ? address(row.source,primary) :
      row.right && typeof row.right === 'object' ? address(row.right,primary) : '', row.relation,row.value,row.limit,row.slack,
      row.structural ? 'Structural domain' : row.binding ? 'Binding' : 'Nonbinding',row.utilization ?? undefined])];
  const response = [['Relaxation','Limit','Objective','Improvement','Status'],
    ...(assessment?.response ?? []).map(item => [item.fraction,item.limit,item.objective,item.gain,item.status])];
  return [
    ['Optimization Results', [['Objective',objectiveLabel || address(result.objectiveRef,primary)],['Direction',model.direction],['Solver status',outcome.status],
      ['Original feasibility',metrics.feasible ? 'Feasible' : 'Infeasible'],
      ['Original objective',metrics.feasible ? outcome.baseline.objective : 'Infeasible'],
      ...(!metrics.feasible ? [['Calculated objective of infeasible original',outcome.baseline.objective]] : []),
      ['Optimal objective',optimum.objective], ...(metrics.feasible ? [['Improvement',improvement(model,outcome.baseline.objective,optimum.objective)]] : []),
      [], ...decisions]],
    ['Constraint Analysis',constraints],
    ...(!metrics.feasible ? [['Original Violations', [['Condition','Reference','Operator','Original value','Limit','Violation'],
      ...metrics.violations.map(row=>[row.name || 'Unnamed constraint',address(row.ref,primary),row.relation,row.actual,row.limit,row.amount])]]] : []),
    ['Bottleneck Assessment', [['Classification',assessment?.classification ?? 'Unavailable'],
      ['Assessment',bottleneckSummary(assessment,primary)],['Opportunity',opportunity(assessment,primary)],
      ['Observed saturation bracket lower fraction',assessment?.observed?.lower],
      ['Observed saturation bracket upper fraction',assessment?.observed?.upper],
      ['Adaptive exploration boundary fraction',assessment?.testedBoundary],
      [], ['Current candidate','Usage','Limit','Slack','Mathematically binding','Discrete single-move scale'],
      ...(assessment?.candidates ?? []).map(row=>[rowName(row,primary),row.value,row.limit,row.slack,row.binding ? 'Yes' : 'No',row.step])]],
    ['Group verification', [['Condition','Retained in trial group','Relaxation fraction','Gain lost if omitted','Materiality cutoff'],
      ...(assessment?.omissionChecks ?? []).flatMap(item=>item.checks.map(check=>[
        rowName(item.row,primary),item.retained ? 'Yes' : 'No',check.fraction,check.difference,check.cutoff]))]],
    ['Debottlenecking', [['Basis','Current slack and decision granularity establish candidates. Adaptive solver tests verify economic significance.'],
      ['Chart method','A round exploration endpoint is independently solved within the adaptive search range. Observed transitions retain their calculated levels. Lines connect verified samples as visual guides.'],
      ['Individual illustration',assessment?.illustrative ? rowName(assessment.illustrative,primary) : assessment?.reason ?? 'Assessment unavailable'],
      [], ...response, [], ['Coordinated relaxation fraction','Coordinated objective','Coordinated gain','Individual gain','Status'],
      ...(assessment?.coordinated ?? []).map(item=>[item.fraction,item.objective,item.gain,item.individualGain,item.status]),
      [], ['Conditions tested together'], ...(assessment?.group ?? []).map(row=>[rowName(row,primary)]),
      [], ['Condition','Adaptive relaxation fraction','Objective','Improvement','Status'],
      ...(assessment?.diagnostics ?? []).flatMap(item=>item.points.map(point=>[rowName(item.row,primary),point.fraction,point.objective,point.gain,point.status]))]],
  ];
}

export function downloadExcel(snapshot) {
  const { book, result, confirmed, workingSheets } = snapshot;
  const edits = result.model.variables.map((item,i) => ({ sheet:item.sheet, cell:item.cell, value:result.outcome.optimized.variables[i] }));
  const create = (changes, reports) => {
    const sheets = recalculate(workingSheets(changes));
    const tabs = new Map(sheets.map(sheet => [sheet.name,sheet]));
    const current = { get({sheet,cell}) {
      const item = tabs.get(sheet)?.cells[cell];
      return item?.recalculationError ? undefined : item?.value;
    } };
    return buildWorkbookExport(book.bytes,changes,{ sheets,current },reports);
  };
  const reports = reportTables(snapshot);
  reports[0][1].push([],['Cache policy','Supported formulas recalculated in changed workbook copies. Unsupported formula caches cleared; Excel can recalculate on open.']);
  const files = {
    'Confirmed original.xlsx': create(confirmed,reports),
    'Optimized.xlsx': create([...confirmed,...edits],reports),
  };
  downloadProject(new Blob([zipSync(files)],{type:'application/zip'}),book.name.replace(/\.xlsx$/i,'')+'.optimization.zip');
}

export async function printReport(snapshot) {
  const { book, result, assessment, primary, advisor, actions, managementObjective } = snapshot;
  const frame = document.createElement('iframe');
  frame.title = 'Decision report print preview';
  frame.setAttribute('aria-hidden','true');
  Object.assign(frame.style,{ position:'fixed',left:'-10000px',width:'760px',height:'1080px',border:'0' });
  document.body.append(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  const node = (parent,tag,text) => {
    const item = doc.createElement(tag);
    if (text != null) item.textContent = text;
    parent.append(item);
    return item;
  };
  const mounted=[];
  function render(parent,element) {
    const root=createRoot(node(parent,'div')); mounted.push(root);
    flushSync(()=>root.render(element));
  }
  doc.title = 'Optimization Decision Report';
  node(doc.head,'style',`@page{margin:16mm}body{font:11pt/1.45 system-ui;color:#182839}h1,h2{color:#07655c}h2{margin:18pt 0 6pt}
    table{width:100%;table-layout:fixed;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:left;padding:4pt;border-bottom:1px solid #d5e0e6}
    tr{break-inside:avoid}th:first-child,td:first-child{width:43%}th:not(:first-child),td:not(:first-child){text-align:right}h2,h3{break-after:avoid}p{white-space:pre-wrap;overflow-wrap:anywhere}figure{margin:0;break-inside:avoid}svg{width:100%;max-height:230px}.constraint-card{break-inside:avoid;border:1px solid #d5e0e6;border-radius:4px;padding:5pt;margin:4pt 0}.constraint-card p{margin:3pt 0}.constraint-card header small{display:block}.bound-track{position:relative;height:4px;border-top:1px solid #6c868f;margin:7pt 3pt}.bound-track span{position:absolute;width:8px;height:8px;border:2px solid #087167;border-radius:50%;top:50%;transform:translate(-50%,-50%);background:#087167}.relaxation-chart figcaption span,.relaxation-chart figcaption small{display:block}.chart-note{font-size:11px;font-weight:bold}.economic-limits{padding:0;list-style:none}.economic-limits li{display:flex;justify-content:space-between;gap:10pt;border-bottom:1px solid #d5e0e6;margin-bottom:4pt}.economic-limits small{display:block}.constraint-card meter{width:100%;height:10pt}.constraint-card[data-economic]{border-left:3px solid #087167}`);
  node(doc.head,'style',constraintColors);
  node(doc.body,'h1','Optimization Decision Report');
  node(doc.body,'p','Economic model · '+book.name);
  for (const [title,rows] of reportTables(snapshot)) {
    if (title === 'Group verification' || title === 'Original Violations') continue;
    node(doc.body,'h2',title);
    if (title === 'Optimization Results') {
      const { model,outcome,metrics,objectiveLabel,objectiveRef,variableLabels }=result;
      const solution=outcome.optimized;
      node(doc.body,'p',(model.direction==='maximize' ? 'Maximize' : 'Minimize')+' · Proven optimum · Original decision '+(metrics.feasible ? 'feasible' : 'infeasible'));
      const table=(heading, entries)=>{
        node(doc.body,'h3',heading);
        const table=node(doc.body,'table');
        const header=node(table,'tr');
        for(const label of ['Label / Cell','Original','Optimized','Change']) node(header,'th',label);
        for(const [label,ref,before,after,delta,type] of entries) {
          const row=node(table,'tr');
          const name=node(row,'td',label || address(ref,primary));
          if(label) { node(name,'br'); node(name,'small',address(ref,primary)); }
          for(const value of [before,after,delta]) node(row,'td',typeof value==='string' ? value : quantity(value,type ?? 'continuous'));
        }
      };
      table('Objective',[[objectiveLabel,objectiveRef,metrics.feasible ? outcome.baseline.objective : 'Infeasible',solution.objective,
        metrics.feasible ? sameValue(outcome.baseline.objective,solution.objective) ? 0 : improvement(model,outcome.baseline.objective,solution.objective) : null]]);
      table('Decision Variables',model.variables.map((item,i)=>[(variableLabels[i] ?? '').replace(/^Decision\s*:\s*/i,''),
        item,item.original,solution.variables[i],solution.variables[i]-item.original,item.type]));
      if (!metrics.feasible) node(doc.body,'p',infeasibilityNote(metrics));
      continue;
    }
    if (title === 'Constraint Analysis') {
      render(doc.body,<ConstraintCards combineConstraints={false} metrics={result.metrics} assessment={assessment} primary={primary} variableLabels={result.variableLabels}/>);
      continue;
    }
    if (title === 'Bottleneck Assessment') {
      render(doc.body,<BottleneckAssessment assessment={assessment} primary={primary}/>);
      continue;
    }
    if (title === 'Debottlenecking') {
      render(doc.body,<ResponseChart assessment={assessment} discrete={result.model.variables.some(item=>item.type!=='continuous')}/>);
      node(doc.body,'p','Chart lines connect verified samples as visual guides. An endpoint without an observed transition shows a tested opportunity within the exploration range. Where shown, the shaded area compares matching tested levels.');
      continue;
    }
    const table = node(doc.body,'table');
    let header = title === 'Constraint Analysis';
    for (const values of rows) {
      if (!values.length) { header = true; continue; }
      const row = node(table,'tr');
      for (const value of values) node(row,header ? 'th' : 'td',typeof value === 'number' ? fmt(value) : value ?? '—');
      header = false;
    }

  }
  node(doc.body,'h2','Discover Insights');
  findings(result.model,result.outcome,result.metrics,assessment,result.interpretation?.objective ?? result.objectiveLabel).forEach(text=>node(doc.body,'p',text));
  if (managementObjective?.trim()) { node(doc.body,'h2','Management objective'); node(doc.body,'p',managementObjective); }
  if (advisor.sections || advisor.fallback) {
    node(doc.body,'h2',advisor.sections ? 'AI Management Advisor' : 'Management summary (non-AI fallback)');
    render(doc.body,<AdvisorNarrative sections={advisor.sections ?? advisor.fallback}/>);
  }
  if (actions.trim()) {
    node(doc.body,'h2','Management Actions');
    node(doc.body,'p','Recorded by the decision maker.');
    node(doc.body,'p',actions);
  }
  node(doc.body,'p','Analysis covers supported linear formulas and sampled individual relaxations. A sampled range does not establish a universal transition or a shadow price.');
  await doc.fonts.ready;
  win.addEventListener('afterprint',()=>{ for (const root of mounted) root.unmount(); frame.remove(); },{once:true});
  win.print();
}
