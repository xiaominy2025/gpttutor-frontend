import { zipSync } from 'fflate';
import { buildWorkbookExport } from './workbook-export.js';
import { downloadProject } from './local-project-save.js';
import { address, improvement, rowName } from './analysis.js';
import { findings, fmt } from './AnalysisPanels.jsx';
import { recalculate } from './model.js';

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
    ['Optimization Results', [['Objective',objectiveLabel],['Direction',model.direction],['Solver status',outcome.status],
      ['Original feasibility',metrics.feasible ? 'Feasible' : 'Infeasible'],['Original objective',outcome.baseline.objective],
      ['Optimal objective',optimum.objective], ...(metrics.feasible ? [['Improvement',improvement(model,outcome.baseline.objective,optimum.objective)]] : []),
      [], ...decisions]],
    ['Constraint Analysis',constraints],
    ['Debottlenecking', [['Basis','Individual 5% relaxations of positive, fixed limits. Observed samples only.'],
      ['Primary condition',assessment?.primary ? rowName(assessment.primary,primary) : assessment?.reason ?? 'Assessment unavailable'],
      [], ...response, [], ['Condition','Tested limit','Improvement','Status'],
      ...(assessment?.comparisons ?? []).map(item => [rowName(item.row,primary),item.limit,item.gain,item.status])]],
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
  const { book, result, assessment, primary, advisor, actions } = snapshot;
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
  doc.title = 'Optimization Decision Report';
  node(doc.head,'style',`@page{margin:16mm}body{font:11pt/1.45 system-ui;color:#182839}h1,h2{color:#07655c}h2{margin:18pt 0 6pt}
    table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:left;padding:4pt;border-bottom:1px solid #d5e0e6}
    tr{break-inside:avoid}h2,h3{break-after:avoid}p{white-space:pre-wrap;overflow-wrap:anywhere}figure{margin:0}svg{max-width:100%}`);
  node(doc.body,'h1','Optimization Decision Report');
  node(doc.body,'p','Economic model · '+book.name);
  for (const [title,rows] of reportTables(snapshot)) {
    node(doc.body,'h2',title);
    const table = node(doc.body,'table');
    let header = title === 'Constraint Analysis';
    for (const values of rows) {
      if (!values.length) { header = true; continue; }
      const row = node(table,'tr');
      for (const value of values) node(row,header ? 'th' : 'td',typeof value === 'number' ? fmt(value) : value ?? '—');
      header = false;
    }
    if (title === 'Debottlenecking') {
      const chart = document.querySelector('[aria-label="Sampled optimal objective by percentage relaxation"]');
      if (chart) node(doc.body,'figure').append(doc.importNode(chart,true));
    }
  }
  node(doc.body,'h2','Discover Insights');
  findings(result.model,result.outcome,result.metrics,assessment,primary).forEach(text=>node(doc.body,'p',text));
  if (advisor.sections) {
    node(doc.body,'h2','AI Management Advisor');
    for (const [heading,text] of advisor.sections) { node(doc.body,'h3',heading); node(doc.body,'p',text); }
  }
  if (actions.trim()) {
    node(doc.body,'h2','Management Actions');
    node(doc.body,'p','Recorded by the decision maker.');
    node(doc.body,'p',actions);
  }
  node(doc.body,'p','Analysis covers supported linear formulas and sampled individual relaxations. A sampled range does not establish a universal transition or a shadow price.');
  await doc.fonts.ready;
  win.addEventListener('afterprint',()=>frame.remove(),{once:true});
  win.print();
}
