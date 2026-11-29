import React from 'react';
import IconAction from './scenario-ui/IconAction.jsx';
import { PanelHeading } from './scenario-ui/PanelHeading.jsx';
import { formatExcelValue } from './scenario-ui/excel-display.js';
import { address, identifier, improvement, rowName } from './analysis.js';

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
  if (assessment.classification==='multiple') {
    const others=(assessment.economic ?? []).filter(row=>!assessment.primary || identifier(row)!==identifier(assessment.primary))
      .map(row=>rowName(row,primary));
    return named ? named+' offers the largest individual gain. '+(others.length ? 'Other limiting conditions include '+others.join(', ')+'.' : '') :
      (others.length ? others.join(', ')+' limit performance in the tested scope. ' : '')+'The evidence does not identify one primary constraint.';
  }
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
  const practical=assessment?.economic?.filter(row=>!row.binding) ?? [];
  const practicalNote=practical.length ? ' '+practical.map(row=>rowName(row,primary)).join(', ')+
    (practical.length===1 ? ' still limits performance despite spare capacity at the optimum.' : ' still limit performance despite spare capacity at the optimum.') : '';
  const comparison=metrics.feasible ? equal(original,optimal) ?
    'The confirmed original decisions already achieve the calculated optimum. Further objective improvement requires a change to constraints or other model assumptions.' :
    'The feasible original can improve by '+fmt(improvement(model,original,optimal))+'.' :
    'The original objective of '+fmt(original)+' comes from an infeasible decision.';
  return ['The proven '+(model.direction==='minimize' ? 'minimum' : 'maximum')+' is '+fmt(optimal)+'. '+comparison+
    (changed.length ? ' Notable optimized decisions are '+changed.join(', ')+'.' : ''),
    bottleneckSummary(assessment,primary)+practicalNote,
    opportunity(assessment,primary)];
}
const questions=['What is the best achievable outcome under my current constraints?',
  'Which constraints are limiting my performance?','How much could I improve performance by relaxing the limiting constraints?'];

function Table({heads,rows}) {
  return <div className="table-wrap"><table className="aligned-results"><colgroup><col/><col/><col/><col/></colgroup><thead><tr>{heads.map(head=><th scope="col" key={head}>{head}</th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}>{row.map((item,j)=><td key={j}>{item}</td>)}</tr>)}</tbody></table></div>;
}
function Panel({id,title,open,toggle,children}) {
  return <section><PanelHeading id={id} title={title} open={open} toggle={toggle}/><div id={id} hidden={!open}>{children}</div></section>;
}
const role = (row,assessment) => assessment?.primary && identifier(row)===identifier(assessment.primary) ?
  'Primary bottleneck' : assessment?.economic?.some(item=>identifier(item)===identifier(row)) ?
    'Additional bottleneck' : row.structural ? 'Structural domain' : row.binding ? 'At limit' :
      row.relation==='<=' ? 'Available capacity' : 'Within limits';

export function ConstraintCards({metrics,assessment,primary}) {
  const resources=metrics.rows.filter(row=>row.kind==='constraint');
  const bounds=Map.groupBy(metrics.rows.filter(row=>row.kind!=='constraint'),row=>row.index);
  const tooltip=row=>(row.binding ? 'Mathematically binding' : 'Mathematically nonbinding')+' · Slack '+fmt(row.slack);
  const status=row=><strong title={tooltip(row)}>{role(row,assessment)}</strong>;
  return <div className="constraint-cards">
    {resources.map(row=><article className="constraint-card" key={identifier(row)} title={tooltip(row)}>
      <header><span>{clean(row.name) || address(row.ref,primary)}
        {row.name && <small>{address(row.ref,primary)}</small>}</span>{status(row)}</header>
      {row.utilization!=null && <meter min="0" max="1" value={row.utilization} aria-label={'Utilization of '+rowName(row,primary)}/>}
      <p>{fmt(row.value)} {({'<=':'≤','>=':'≥','=':'='})[row.relation]} {fmt(row.limit)} · {
        row.relation==='=' ? 'Residual '+fmt(Math.abs(row.slack)) : row.relation==='>=' ?
          'Above minimum '+fmt(row.slack) : 'Remaining '+fmt(row.slack)}</p>
    </article>)}
    {[...bounds].map(([index,rows])=>{
      const lower=rows.find(row=>row.kind==='lower'),upper=rows.find(row=>row.kind==='upper');
      const item=rows[0], ranged=lower && upper && upper.limit>lower.limit;
      const fill=ranged ? Math.max(0,Math.min(100,(item.value-lower.limit)*100/(upper.limit-lower.limit))) : 0;
      return <article className="constraint-card" key={'bound-'+index}>
        <header><span>{address(item.ref,primary)} · {item.structural ? 'Structural domain' : 'Decision bounds'}</span>
          {rows.filter(row=>role(row,assessment).includes('bottleneck')).map(row=><span key={identifier(row)}>{status(row)}</span>)}</header>
        {ranged && <div className="bound-track" role="img" aria-label={fmt(item.value)+' between '+fmt(lower.limit)+' and '+fmt(upper.limit)}>
          <span style={{left:fill+'%'}}/></div>}
        <p>{lower ? 'Min '+fmt(lower.limit) : 'No minimum'} · <strong>{fmt(item.value)} optimal</strong> · {upper ? 'Max '+fmt(upper.limit) : 'No maximum'}</p>
        {!item.structural && <small>{rows.map(row=><span key={identifier(row)} title={tooltip(row)}>{row.kind==='lower' ? 'Above minimum ' : 'Below maximum '}{fmt(row.slack)}{' · '}</span>)}</small>}
      </article>;
    })}
  </div>;
}

export function ResponseChart({assessment,primary}) {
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
  const top=highest(coordinated.length ? coordinated : individual);
  const endpoint=assessment?.observed?.upper;
  const endpointX=endpoint==null ? null : xy({fraction:endpoint,gain:0})[0];
  return <figure className="relaxation-chart">
    <svg viewBox="0 0 465 165" className="curve" role="img" aria-label={label}>
      <path d="M95 20V112H430" stroke="currentColor" fill="none"/>
      <text x="4" y="16">Improvement</text><text x="4" y="35">{fmt(maxY,2)}</text>
      <text x="78" y="114">0</text><text x="95" y="138">0%</text><text x="390" y="138">{pct(maxX)}</text>
      {top?.gain>0 && <text x="428" y="20" textAnchor="end" className="chart-note">Gain {fmt(top.gain,2)}</text>}
      {coordinated.length > 0 && <>
        <circle cx="102" cy="151" r="4" fill="#087167"/><text x="112" y="156">Coordinated</text>
        {Boolean(dual) && <><circle cx="245" cy="151" r="4" fill="#315674"/><text x="255" y="156">Individual</text></>}
      </>}
      {Boolean(dual) && <polygon points={line(coordinated)+' '+line([...individual].reverse())} fill="#cdebe5"/>}
      {[[individual,'#315674','Individual'],[coordinated,'#087167','Coordinated']].map(([data,color,name])=>
        <g key={name}>{data.map(item=>{const [x,y]=xy(item);return <circle key={item.fraction} cx={x} cy={y} r="4" fill={color}><title>{name} {pct(item.fraction)} · {fmt(item.gain)}</title></circle>;})}</g>)}
      {endpointX!=null && <><path d={'M'+endpointX+' 22V112'} stroke="#526e82" strokeDasharray="3 4"/>
        <text x={Math.min(345,endpointX+5)} y="125" className="chart-note">{pct(endpoint)} observed endpoint</text></>}
    </svg>
    <figcaption>
      {assessment.primary && <span><strong>Individual</strong> · {rowName(assessment.primary,primary)} alone.</span>}
      {coordinated.length>0 && <span><strong>Coordinated</strong> · {assessment.group.map(row=>rowName(row,primary)).join(', ')}.</span>}
      {Boolean(dual) && <small title="Each dot is a verified solve. The band connects the gaps at sampled points.">Shaded area shows the additional opportunity at the tested points.</small>}
    </figcaption>
  </figure>;
}

export default function AnalysisPanels({result,assessment,analysisStatus,primary,open,toggle,actions,setActions,advisor,requestAdvice,actionsReview,managementObjective,setManagementObjective}) {
  const {model,outcome,metrics,objectiveLabel,variableLabels,objectiveRef}=result??{};
  const solution=outcome?.optimized;
  const gain=solution && improvement(model,outcome.baseline.objective,solution.objective);
  const percent=solution && metrics.feasible && outcome.baseline.objective>0 ? gain/outcome.baseline.objective : null;
  const insights=solution ? findings(model,outcome,metrics,assessment,primary,variableLabels) : [];
  const pair={results:'results',constraints:'results',assessment:'debottleneck',debottleneck:'debottleneck',insights:'advisor',advisor:'advisor'};
  const panel=(key,title,children)=><Panel id={'optimization-'+key} title={title} open={open[pair[key]]} toggle={()=>toggle(pair[key])}>{children}</Panel>;
  const heads=['Label / Cell','Original','Optimized','Change'];
  return <div className="optimization-analysis">
    {panel('results','Optimization Results',!outcome ? <p>Run the economic model to see results.</p> : <>
      <p><strong>{solution ? 'Proven optimal solution' : outcome.status==='uncertain' ? 'Solve unsuccessful or optimum unverified' : outcome.status}</strong>{outcome.solverStatus && ' · '+outcome.solverStatus}</p>
      {solution && <>
        <h3>Objective: {model.direction==='maximize' ? 'Maximize' : 'Minimize'}</h3><Table heads={heads} rows={[[formatLabel(objectiveLabel,objectiveRef,primary),fmt(outcome.baseline.objective),fmt(solution.objective),
          metrics.feasible ? fmt(gain)+(percent==null ? '' : ' ('+pct(percent)+')') : '—']]}/>
        <h3>Decision Variables</h3><Table heads={heads} rows={model.variables.map((item,i)=>[formatLabel(variableLabels[i],item,primary),fmt(item.original),
          fmt(solution.variables[i],item.type==='continuous' ? 4 : 0),fmt(solution.variables[i]-item.original)])}/>
        <p>{insights[0]}</p>
      </>}
    </>)}
    {panel('constraints','Constraint Analysis', solution ? <ConstraintCards metrics={metrics} assessment={assessment} primary={primary}/> : <p>Optimization results are required.</p>)}
    {panel('assessment','Bottleneck Assessment', <>
      {analysisStatus && <p role="status">{analysisStatus}</p>}
      {assessment && <h3>{({single:'Single dominant bottleneck',multiple:'Multiple interacting bottlenecks',unclear:'No clear economic bottleneck'})[assessment.classification]}</h3>}
      <p>{bottleneckSummary(assessment,primary)}</p>
      {Boolean(assessment?.economic?.length) && <ul>{assessment.economic.map(row=><li key={identifier(row)}>
        {rowName(row,primary)} · {role(row,assessment)}{row.kind==='lower' || row.relation==='>=' ? ' · Minimum commitment' : ''}
      </li>)}</ul>}
      {assessment?.observed && <p>Most of the individual gain was reached between {pct(assessment.observed.lower)} and {pct(assessment.observed.upper)}.</p>}
      {assessment?.coordinated?.length>0 && <p>Coordinated action delivered a larger verified gain in the tested range.</p>}
    </>)}
    {panel('debottleneck','Debottlenecking Analysis', <>
      <ResponseChart assessment={assessment} primary={primary}/>
      <p title="Observed solver samples. Equal percentage relaxations can have different costs.">{opportunity(assessment,primary)}</p>
    </>)}
    {panel('insights','Discover Insights',insights.length ? questions.map((question,i)=>
      <article key={question} className="discovery-item"><strong>{question}</strong><p>{insights[i]}</p></article>) : <p>Run optimization to generate insights.</p>)}
    {panel('advisor','AI Management Advisor', <>
      <form className="perspective-form" onSubmit={event=>{event.preventDefault();requestAdvice();}}>
        <label className="perspective-context">Strategic objectives or business context (optional)
          <textarea aria-label="Management objective" rows="2" maxLength={600} value={managementObjective}
            onChange={event=>setManagementObjective(event.target.value)}/>
        </label>
        <IconAction type="submit" icon={advisor.pending ? 'loading' : 'sparkle'} label="Generate AI Advice"
          aria-busy={Boolean(advisor.pending)} disabled={!solution || advisor.pending || Boolean(analysisStatus)}/>
      </form>
      {advisor.error && <p role="alert">{advisor.error}</p>}
      {advisor.previous && <details><summary>Previous saved advice</summary><p>Regenerate advice for the current analysis.</p>
        {advisor.previous.map(([heading,text])=><article key={heading}><h3>{heading}</h3><p>{text}</p></article>)}</details>}
      {advisor.sections?.map(([heading,text])=><article key={heading}><h3>{heading}</h3><p>{text}</p></article>)}
      <label className="management-actions">Management Actions<textarea aria-label="Management Actions" value={actions} maxLength={16000} onChange={event=>setActions(event.target.value)}/></label>
      {actions && actionsReview && <p>These actions were recorded before the current model changes.</p>}
    </>)}
  </div>;
}
