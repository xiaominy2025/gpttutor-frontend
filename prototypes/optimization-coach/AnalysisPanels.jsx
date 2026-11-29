import React from 'react';
import IconAction from './scenario-ui/IconAction.jsx';
import { PanelHeading } from './scenario-ui/PanelHeading.jsx';
import { approximatePct, conditionLabel, fmt, infeasibilityNote, operational, pct, quantity, sameValue } from './management.js';
import { address, identifier, improvement, rowName } from './analysis.js';

const highest = samples => samples?.reduce((best,item)=>item.gain > (best?.gain ?? -Infinity) ? item : best,null);
const clean = label => label?.replace(/^Decision\s*:\s*/i,'');
const formatLabel = (label,ref,primary) => <>{clean(label) || address(ref,primary)}{label && <small>{address(ref,primary)}</small>}</>;

export function bottleneckSummary(assessment) {
  if (!assessment) return 'Economic bottleneck assessment is pending.';
  if (assessment.classification==='single') return conditionLabel(assessment.primary)+' is the identified practical bottleneck.';
  if (assessment.classification==='multiple') return assessment.economic.map(conditionLabel).join(' and ')+' limit performance within the conditions tested.';
  return assessment.reason || 'The evidence does not establish a clear economic bottleneck.';
}

export function opportunity(assessment) {
  if (!assessment) return 'The relaxation response is being assessed.';
  const focused=highest(assessment.response);
  const together=highest(assessment.coordinated);
  const parts=[];
  if (focused?.gain>0) {
    parts.push(assessment.observed ? 'At '+approximatePct(assessment.observed.upper)+' relaxation, the individual experiment delivered '+fmt(focused.gain)+
      ', nearly all of its observed gain.' : 'The individual experiment improved the objective by '+fmt(focused.gain)+' at '+pct(focused.fraction)+' relaxation.');
  }
  if (!assessment.observed && focused?.gain>0 && assessment.furtherPrimary) parts.push('The gain had yet to level off over the range tested.');
  if (together?.gain>0) parts.push('At '+pct(together.fraction)+' relaxation, changing the limits together improved the objective by '+
    fmt(together.gain)+(together.individualGain==null ? '.' :
      ', or '+fmt(together.gain-together.individualGain)+' more than the individual experiment.'));
  return parts.join(' ') || assessment.reason || 'The tested changes did not establish an improvement.';
}

function constraintNarrative(assessment) {
  if (!assessment?.economic?.length) return assessment?.reason || 'The available tests have yet to identify a clear economic bottleneck.';
  const names=[...new Set(assessment.economic.map(conditionLabel))];
  const primary=assessment.primary && conditionLabel(assessment.primary);
  const others=names.filter(name=>name!==primary);
  const statement=primary ? primary+' is the practical limit under current conditions.' :
    'The tests indicate that '+names.join(', ')+' limit performance together.';
  const additional=primary && others.length ? ' Other important limits include '+others.join(', ')+'.' : '';
  const practical=assessment.economic.some(row=>row.practical) ?
    ' Some resources have too little capacity left to support a one-unit increase in a decision tied to them.' : '';
  return statement+additional+practical;
}

export function findings(model,outcome,metrics,assessment) {
  if (!outcome.optimized) return [];
  const original=outcome.baseline.objective, optimal=outcome.optimized.objective;
  const outcomeText='The '+(model.direction==='minimize' ? 'lowest' : 'highest')+' achievable objective is '+fmt(optimal)+'.';
  const comparison=metrics.feasible ? sameValue(original,optimal) ?
    'The confirmed original plan already achieves the optimum.' :
    'That improves on the original plan by '+fmt(improvement(model,original,optimal))+'.' :
    infeasibilityNote(metrics);
  return [outcomeText+' '+comparison,constraintNarrative(assessment),opportunity(assessment)];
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
  'Bottleneck' : assessment?.economic?.some(item=>identifier(item)===identifier(row)) ?
    'Bottleneck' : row.structural ? 'Structural domain' : row.binding ? 'At limit' :
      row.relation==='<=' ? 'Available capacity' : 'Within limits';

export function ConstraintCards({metrics,assessment,primary,variableLabels=[]}) {
  const resources=metrics.rows.filter(row=>row.kind==='constraint');
  const bounds=Map.groupBy(metrics.rows.filter(row=>row.kind!=='constraint'),row=>row.index);
  const tooltip=row=>(row.binding ? 'Mathematically binding' : 'Mathematically nonbinding')+' · Slack '+fmt(row.slack);
  const status=row=><strong title={tooltip(row)}>{role(row,assessment)}</strong>;
  return <div className="constraint-cards">
    {resources.map(row=><article className="constraint-card" key={identifier(row)} title={tooltip(row)}>
      <header><span>{clean(row.name) || address(row.ref,primary)}
        {row.name && <small>{address(row.ref,primary)}</small>}</span>{status(row)}</header>
      {row.utilization!=null && <meter min="0" max="1" value={row.utilization} aria-label={'Utilization of '+rowName(row,primary)}/>}
      <p>{operational(row.value)} {row.utilization!=null ? '/' : ({'<=':'≤','>=':'≥','=':'='})[row.relation]} {operational(row.limit)} · {
        row.relation==='=' ? 'Residual '+operational(Math.abs(row.slack)) : row.relation==='>=' ?
          'Above minimum '+operational(row.slack) : operational(row.slack)+' remaining'}</p>
    </article>)}
    {[...bounds].map(([index,rows])=>{
      const lower=rows.find(row=>row.kind==='lower'),upper=rows.find(row=>row.kind==='upper');
      const item=rows[0], ranged=lower && upper && upper.limit>lower.limit;
      const fill=ranged ? Math.max(0,Math.min(100,(item.value-lower.limit)*100/(upper.limit-lower.limit))) : 0;
      return <article className="constraint-card" key={'bound-'+index}>
        <header><span>{clean(variableLabels[index]) || 'Decision variable'}<small>{address(item.ref,primary)}{item.structural ? ' · Structural domain' : ''}</small></span>
          {rows.filter(row=>role(row,assessment).includes('bottleneck')).map(row=><span key={identifier(row)}>{status(row)}</span>)}</header>
        {ranged && <div className="bound-track" role="img" aria-label={operational(item.value)+' between '+operational(lower.limit)+' and '+operational(upper.limit)}>
          <span style={{left:fill+'%'}}/></div>}
        <p>{lower ? 'Min '+operational(lower.limit) : 'No minimum'} · <strong>{operational(item.value)} optimal</strong> · {upper ? 'Max '+operational(upper.limit) : 'No maximum'}</p>
        {!item.structural && <small>{rows.map(row=><span key={identifier(row)} title={tooltip(row)}>{row.kind==='lower' ? 'Above minimum ' : 'Below maximum '}{operational(row.slack)}{' · '}</span>)}</small>}
      </article>;
    })}
  </div>;
}

export function BottleneckAssessment({assessment,primary}) {
  return <>{assessment && <h3>{({single:'Single dominant bottleneck',multiple:'Multiple interacting bottlenecks',unclear:'No clear economic bottleneck'})[assessment.classification]}</h3>}
      {Boolean(assessment?.economic?.length) && <ul className="economic-limits">{assessment.economic.map(row=><li key={identifier(row)}>
        <span>{conditionLabel(row)}<small>{address(row.ref,primary)}</small></span>
        <strong>{role(row,assessment)}{row.kind==='lower' || row.relation==='>=' ? ' · Minimum commitment' : ''}</strong>
      </li>)}</ul>}
      {assessment && <p>{assessment.classification==='unclear' ? bottleneckSummary(assessment,primary) :
        assessment.classification==='single' ? 'The tests support focusing first on this limit.' : 'Consider coordinated changes because these limits can hold back improvement together.'}</p>}</>;
}

export function ResponseChart({assessment,primary,discrete=false}) {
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
    <svg viewBox="0 0 465 155" className="curve compact-curve" role="img" aria-label={label}>
      <path d="M95 20V112H430" stroke="currentColor" fill="none"/>
      <text x="4" y="16">Objective improvement</text><text x="260" y="151" textAnchor="middle">Limit relaxation</text>
      {[0,.5,1].map(fraction=><g key={fraction}>
        <path d={'M91 '+(112-88*fraction)+'H95'} stroke="currentColor"/>
        <text x="87" y={116-88*fraction} textAnchor="end">{fmt(maxY*fraction)}</text>
        <path d={'M'+(95+335*fraction)+' 112v4'} stroke="currentColor"/>
        <text x={95+335*fraction} y="138" textAnchor={fraction===0 ? 'start' : fraction===1 ? 'end' : 'middle'}>{pct(maxX*fraction)}</text>
      </g>)}
      {top?.gain>0 && <text x="428" y="20" textAnchor="end" className="chart-note">Gain {fmt(top.gain)}</text>}
      {Boolean(dual) && <polygon points={line(coordinated)+' '+line([...individual].reverse())} fill="#cdebe5"/>}
      {[[individual,'#315674','Individual'],[coordinated,'#087167','Coordinated']].map(([data,color,name])=>
        <g key={name}>{data.length>0 && <polyline points={line(data)} stroke={color} strokeWidth="2" strokeDasharray={discrete ? '4 3' : undefined} fill="none"/>
          }{data.map((item,index)=>{const [x,y]=xy(item);return <circle key={item.fraction} cx={x} cy={y}
            r={index===data.length-1 ? 4 : 7} fill={index===data.length-1 ? color : 'transparent'}><title>{name} {item.fraction*100}% · {item.gain}</title></circle>;})}</g>)}
      {endpointX!=null && <><path d={'M'+endpointX+' 22V112'} stroke="#526e82" strokeDasharray="3 4"/>
        <text x={Math.min(345,endpointX+5)} y="125" className="chart-note">{approximatePct(endpoint)} observed endpoint</text></>}
    </svg>
    <figcaption>
      {assessment.illustrative && <span className="chart-series" data-series="individual"><strong>Individual</strong> · {conditionLabel(assessment.illustrative)} alone{individual.length>0 && ' · '+fmt(individual.at(-1).gain)+' gain at the last sample'}</span>}
      {coordinated.length>0 && <span className="chart-series" data-series="coordinated"><strong>Coordinated</strong> · {assessment.group.map(conditionLabel).join(', ')}.</span>}
      {(coordinated.length>0 ? !assessment.coordinatedObserved : endpoint==null) && <small>Saturation was not established through the tested {coordinated.length ? 'coordinated' : 'individual'} boundary.</small>}
      {Boolean(dual) && <small title="The band connects the gaps at verified sample points.">Shaded area shows the additional opportunity at the tested points.</small>}
      {discrete && <small>Dashed guides connect tested points. Changes between them were not measured.</small>}
    </figcaption>
  </figure>;
}

export default function AnalysisPanels({result,assessment,analysisStatus,primary,open,toggle,actions,setActions,advisor,requestAdvice,actionsReview,managementObjective,setManagementObjective}) {
  const {model,outcome,metrics,objectiveLabel,variableLabels,objectiveRef}=result??{};
  const solution=outcome?.optimized;
  const gain=solution && (sameValue(outcome.baseline.objective,solution.objective) ? 0 : improvement(model,outcome.baseline.objective,solution.objective));
  const percent=solution && metrics.feasible && outcome.baseline.objective>0 ? gain/outcome.baseline.objective : null;
  const insights=solution ? findings(model,outcome,metrics,assessment,primary,variableLabels) : [];
  const pair={results:'results',constraints:'results',assessment:'debottleneck',debottleneck:'debottleneck',insights:'advisor',advisor:'advisor'};
  const panel=(key,title,children)=><Panel id={'optimization-'+key} title={title} open={open[pair[key]]} toggle={()=>toggle(pair[key])}>{children}</Panel>;
  const heads=['Label / Cell','Original','Optimized','Change'];
  return <div className="optimization-analysis">
    {panel('results','Optimization Results',!outcome ? <p>Run the economic model to see results.</p> : <>
      {!solution && <p role="status"><strong>{outcome.status==='uncertain' ? 'Solve unsuccessful or optimum unverified' : outcome.status}</strong>{outcome.solverStatus && ' · '+outcome.solverStatus}</p>}
      {solution && <>
        <h3>Objective: {model.direction==='maximize' ? 'Maximize' : 'Minimize'}</h3><Table heads={heads} rows={[[formatLabel(objectiveLabel,objectiveRef,primary),metrics.feasible ? fmt(outcome.baseline.objective) : 'Infeasible',fmt(solution.objective),
          metrics.feasible ? fmt(gain)+(percent==null ? '' : ' ('+pct(percent)+')') : '—']]}/>
        <h3>Decision Variables</h3><Table heads={heads} rows={model.variables.map((item,i)=>[formatLabel(variableLabels[i],item,primary),quantity(item.original,item.type),
          quantity(solution.variables[i],item.type),quantity(solution.variables[i]-item.original,item.type)])}/>
        <p>{metrics.feasible ? insights[0] : infeasibilityNote(metrics)}</p>
      </>}
    </>)}
    {panel('constraints','Constraint Analysis', solution ? <ConstraintCards metrics={metrics} assessment={assessment} primary={primary} variableLabels={variableLabels}/> : <p>Optimization results are required.</p>)}
    {panel('assessment','Bottleneck Assessment', <>
      {analysisStatus && <p role="status">{analysisStatus}</p>}
      <BottleneckAssessment assessment={assessment} primary={primary}/>
    </>)}
    {panel('debottleneck','Debottlenecking Analysis', assessment?.response?.length>1 || assessment?.coordinated?.length>1 ?
      <ResponseChart assessment={assessment} primary={primary} discrete={model?.variables.some(item=>item.type!=='continuous')}/> :
      <p>{assessment?.reason || 'Verified relaxation results will appear here.'}</p>)}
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
