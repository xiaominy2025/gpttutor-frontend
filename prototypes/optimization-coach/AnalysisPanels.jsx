import React from 'react';
import { PanelHeading } from './scenario-ui/PanelHeading.jsx';
import { formatExcelValue } from './scenario-ui/excel-display.js';
import { address, improvement, rowName } from './analysis.js';

export const fmt = (value,digits=4) => value == null ? '—' : formatExcelValue(Math.abs(value) < .5 * 10 ** -digits ? 0 : value,'#,##0'+(digits ? '.'+'#'.repeat(digits) : ''));
const pct = fraction => fmt(fraction*100,3)+'%';
const highest = samples => samples?.reduce((best,item)=>item.gain > (best?.gain ?? -Infinity) ? item : best,null);
const equal = (a,b) => Math.abs(a-b) <= Math.max(1e-6,Math.max(Math.abs(a),Math.abs(b))*1e-10);
const clean = label => label?.replace(/^Decision\s*:\s*/i,'');
const formatLabel = (label,ref,primary) => <>{clean(label) || address(ref,primary)}{label && <small>{address(ref,primary)}</small>}</>;

export function bottleneckSummary(assessment,primary) {
  if (!assessment) return 'Economic bottleneck assessment is pending.';
  const named = assessment.primary && rowName(assessment.primary,primary);
  if (assessment.classification==='single') return named+' offers the strongest verified individual opportunity within the tested scope.';
  if (assessment.classification==='multiple') return named ?
    named+' offers the largest verified individual gain, and other limits also matter.' :
    'Several limits matter within the tested scope. The evidence does not identify one primary constraint.';
  return assessment.reason || 'The available evidence does not establish a clear economic bottleneck.';
}

export function opportunity(assessment,primary) {
  if (!assessment) return 'The relaxation response is being assessed.';
  const individual=highest(assessment.response);
  const together=highest(assessment.coordinated);
  const named=assessment.primary && rowName(assessment.primary,primary);
  const focus = named && individual?.gain > 0 ?
    named+' increased objective performance by '+fmt(individual.gain)+' at '+pct(individual.fraction)+' individual relaxation. ' : '';
  const range = assessment.observed ?
    'Nearly all of the observed individual gain was reached between '+pct(assessment.observed.lower)+' and '+pct(assessment.observed.upper)+'. ' :
    assessment.furtherPrimary ? 'The tested individual response did not establish saturation. ' : '';
  const coordination = together && together.gain > 0 ?
    'Coordinated relaxation of '+assessment.group.map(row=>rowName(row,primary)).join(', ')+' delivered '+fmt(together.gain)+' improvement at '+pct(together.fraction)+
      (together.individualGain == null ? ' versus the baseline.' : ', adding '+fmt(together.gain-together.individualGain)+' over the individual experiment.') : '';
  return (focus+range+coordination).trim() || assessment.reason || 'The available experiments did not establish an improvement.';
}

export function findings(model,outcome,metrics,assessment,primary,labels=[]) {
  if (!outcome.optimized) return [];
  const original=outcome.baseline.objective, optimal=outcome.optimized.objective;
  const changed=model.variables.flatMap((item,i)=>equal(item.original,outcome.optimized.variables[i]) ? [] :
    [(clean(labels[i]) || address(item,primary))+' to '+fmt(outcome.optimized.variables[i])]).slice(0,3);
  const bound=metrics.rows.filter(row=>row.binding && !row.structural).length;
  const comparison=metrics.feasible ? equal(original,optimal) ?
    'The confirmed original decisions already achieve the calculated optimum. Further objective improvement requires a change to constraints or other model assumptions.' :
    'The feasible original can improve by '+fmt(improvement(model,original,optimal))+'.' :
    'The original objective of '+fmt(original)+' comes from an infeasible decision.';
  return ['The proven '+(model.direction==='minimize' ? 'minimum' : 'maximum')+' is '+fmt(optimal)+'. '+comparison+
    (changed.length ? ' Notable optimized decisions are '+changed.join(', ')+'.' : ''),
    bound+' nonstructural conditions bind at the optimum. '+bottleneckSummary(assessment,primary),
    opportunity(assessment,primary)];
}
const questions=['What is the best achievable outcome under my current constraints?',
  'Which constraints are limiting my performance?','How much could I improve performance by relaxing the limiting constraints?'];

function Table({heads,rows}) {
  return <div className="table-wrap"><table><thead><tr>{heads.map(head=><th scope="col" key={head}>{head}</th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}>{row.map((item,j)=><td key={j}>{item}</td>)}</tr>)}</tbody></table></div>;
}
function Panel({id,title,open,toggle,children}) {
  return <section><PanelHeading id={id} title={title} open={open} toggle={toggle}/><div id={id} hidden={!open}>{children}</div></section>;
}
export function ConstraintCards({metrics,assessment,primary}) {
  const ranked = [...metrics.rows].sort((a,b)=>Number(a.structural??false)-Number(b.structural??false));
  return <div className="constraint-cards">{ranked.map(row=>{
    const gain=assessment?.comparisons?.find(item=>item.row.kind===row.kind && item.row.index===row.index)?.gain;
    return <article className="constraint-card" key={row.kind+':'+row.index} data-economic={gain>1e-6 || undefined}>
      <header><strong>{clean(row.name) || address(row.ref,primary)}</strong>{row.name && <small>{address(row.ref,primary)}</small>}</header>
      <p>{fmt(row.value)} {({'<=':'≤','>=':'≥','=':'='})[row.relation]} {fmt(row.limit)} · {row.structural ? 'Structural domain' : row.binding ? 'Binding' : 'Nonbinding'}</p>
      {row.utilization != null && !row.structural && <meter min="0" max="1" value={row.utilization} aria-label={'Utilization of '+rowName(row,primary)}/>}
      <small>{row.relation==='=' ? 'Absolute residual ' : row.relation==='>=' ? 'Surplus above minimum ' : 'Remaining capacity '}
        {fmt(row.relation==='=' ? Math.abs(row.slack) : row.slack)}
        {row.utilization != null && !row.structural ? ' · '+(row.utilization < 1 && pct(row.utilization) === '100%' ? '<100%' : pct(row.utilization))+' used' : ''}
        {gain != null ? ' · Individual 5% gain '+fmt(gain) : ''}</small>
    </article>;
  })}</div>;
}

export function ResponseChart({assessment}) {
  const coordinated=assessment?.coordinated ?? [];
  const dual=coordinated.length && coordinated.every(item=>item.individualGain != null);
  const individual=dual ? coordinated.map(item=>({...item,gain:item.individualGain})) :
    coordinated.length ? [] : assessment?.response ?? [];
  const series=[...individual,...coordinated].filter(item=>item.gain != null);
  if (series.length<2) return null;
  const maxX=Math.max(...series.map(item=>item.fraction));
  const maxY=Math.max(...series.map(item=>item.gain),1e-8);
  const xy=item=>[95+335*item.fraction/maxX,112-88*item.gain/maxY];
  const line=list=>list.map(item=>xy(item).join(',')).join(' ');
  const label='Verified objective improvement by constraint relaxation';
  return <figure className="relaxation-chart">
    <svg viewBox="0 0 465 155" className="curve" role="img" aria-label={label}>
      <path d="M95 20V112H430" stroke="currentColor" fill="none"/>
      <text x="4" y="16">Improvement</text><text x="4" y="35">{fmt(maxY,2)}</text>
      <text x="78" y="114">0</text><text x="95" y="138">0%</text><text x="390" y="138">{pct(maxX)}</text>
      {coordinated.length > 0 && <>
        <circle cx="210" cy="10" r="4" fill="#087167"/><text x="220" y="15">Coordinated</text>
        {Boolean(dual) && <><circle cx="347" cy="10" r="4" fill="#315674"/><text x="357" y="15">Individual</text></>}
      </>}
      {Boolean(dual) && <polygon points={line(coordinated)+' '+line([...individual].reverse())} fill="#cdebe5"/>}
      {[[individual,'#315674','Individual'],[coordinated,'#087167','Coordinated']].map(([data,color,name])=>
        <g key={name}>{data.map(item=>{const [x,y]=xy(item);return <circle key={item.fraction} cx={x} cy={y} r="4" fill={color}><title>{name} {pct(item.fraction)} · {fmt(item.gain)}</title></circle>;})}</g>)}
    </svg>
    <figcaption>{coordinated.length ? dual ? 'Individual and coordinated samples. Shading shows the verified difference at tested points.' :
      'Coordinated samples against the baseline. No unique individual primary constraint was established.' : 'Individual relaxation samples.'}</figcaption>
  </figure>;
}

export default function AnalysisPanels({result,assessment,analysisStatus,primary,open,toggle,actions,setActions,advisor,requestAdvice,actionsReview}) {
  const {model,outcome,metrics,objectiveLabel,variableLabels,objectiveRef}=result??{};
  const solution=outcome?.optimized;
  const gain=solution && improvement(model,outcome.baseline.objective,solution.objective);
  const percent=solution && metrics.feasible && outcome.baseline.objective>0 ? gain/outcome.baseline.objective : null;
  const insights=solution ? findings(model,outcome,metrics,assessment,primary,variableLabels) : [];
  const panel=(key,title,children)=><Panel id={'optimization-'+key} title={title} open={open[key]} toggle={()=>toggle(key)}>{children}</Panel>;
  const heads=['Label / Cell','Original','Optimized','Change'];
  return <div className="optimization-analysis">
    {panel('results','Optimization Results',!outcome ? <p>Run the economic model to see results.</p> : <>
      <p><strong>{solution ? 'Proven optimal solution' : outcome.status==='uncertain' ? 'Solve unsuccessful or optimum unverified' : outcome.status}</strong>{outcome.solverStatus && ' · '+outcome.solverStatus}</p>
      {solution && <>
        <p>{model.direction==='maximize' ? 'Maximize' : 'Minimize'}{!metrics.feasible && ' · Original decision is infeasible'}</p>
        {metrics.feasible && equal(outcome.baseline.objective,solution.objective) && <p>The confirmed original plan already achieves the optimum. Further improvement requires a change in constraints or model assumptions.</p>}
        <h3>Objective</h3><Table heads={heads} rows={[[formatLabel(objectiveLabel,objectiveRef,primary),fmt(outcome.baseline.objective),fmt(solution.objective),
          metrics.feasible ? fmt(gain)+(percent==null ? '' : ' ('+pct(percent)+')') : '—']]}/>
        <h3>Decision Variables</h3><Table heads={heads} rows={model.variables.map((item,i)=>[formatLabel(variableLabels[i],item,primary),fmt(item.original),
          fmt(solution.variables[i],item.type==='continuous' ? 4 : 0),fmt(solution.variables[i]-item.original)])}/>
      </>}
    </>)}
    {panel('constraints','Constraint Analysis', solution ? <ConstraintCards metrics={metrics} assessment={assessment} primary={primary}/> : <p>Optimization results are required.</p>)}
    {panel('assessment','Bottleneck Assessment', <>
      {analysisStatus && <p role="status">{analysisStatus}</p>}
      <p>{bottleneckSummary(assessment,primary)}</p>
      {assessment && <><p>{opportunity(assessment,primary)}</p>
        {assessment.endpointConditions?.length>0 && <details><summary>Conditions near the individual endpoint</summary><ul>
          {assessment.endpointConditions.map(({row,slack,newlyBinding})=><li key={row.kind+':'+row.index}>{rowName(row,primary)} · {newlyBinding ? 'Newly binding' : 'Slack '+fmt(slack)}</li>)}
        </ul></details>}
        {assessment.comparisons?.some(item=>item.gain>1e-6) && <ul>{assessment.comparisons.filter(item=>item.gain>1e-6).map(item=>
          <li key={item.row.kind+':'+item.row.index}>{rowName(item.row,primary)} · {fmt(item.gain)} gain at 5%</li>)}</ul>}
      </>}
    </>)}
    {panel('debottleneck','Debottlenecking Analysis', <>
      <p>{opportunity(assessment,primary)}</p>
      <ResponseChart assessment={assessment}/>
      {assessment && <details><summary>Comparison basis and limitations</summary><p>Individual ranking uses 5% changes to positive fixed limits. Matching percentages do not imply matching costs.
        The chart shows verified samples. A plateau in these samples does not establish global saturation or an exact marginal range.
        Coordinated tests relax at most four selected limits and leave unrelated worksheet relationships unchanged.</p>{assessment.reason && <p>{assessment.reason}</p>}</details>}
    </>)}
    {panel('insights','Discover Insights',insights.length ? questions.map((question,i)=>
      <article key={question} className="discovery-item"><strong>{question}</strong><p>{insights[i]}</p></article>) : <p>Run optimization to generate insights.</p>)}
    {panel('advisor','AI Management Advisor', <>
      <button type="button" disabled={!solution || advisor.pending || Boolean(analysisStatus)} onClick={requestAdvice}>{advisor.pending ? 'Generating…' : 'Generate management advice'}</button>
      {advisor.error && <p role="alert">{advisor.error}</p>}
      {advisor.previous && <details><summary>Previous saved advice</summary><p>Regenerate advice for the current analysis.</p>
        {advisor.previous.map(([heading,text])=><article key={heading}><h3>{heading}</h3><p>{text}</p></article>)}</details>}
      {advisor.sections?.map(([heading,text])=><article key={heading}><h3>{heading}</h3><p>{text}</p></article>)}
      <label className="management-actions">Management Actions<textarea aria-label="Management Actions" value={actions} maxLength={16000} onChange={event=>setActions(event.target.value)}/></label>
      {actions && actionsReview && <p>These actions were recorded before the current model changes.</p>}
    </>)}
  </div>;
}
