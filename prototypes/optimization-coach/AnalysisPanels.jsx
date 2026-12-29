import React from 'react';
import './constraint-colors.css';
import AdvisorNarrative from './AdvisorNarrative.jsx';
import IconAction from './scenario-ui/IconAction.jsx';
import { PanelHeading } from './scenario-ui/PanelHeading.jsx';
import { achievableObjective, businessCondition, capacityAvailable, capacityPercent, conditionLabel, conditionPriority, constraintCategories, fmt, infeasibilityNote, operational, pct, quantity, sameValue, sentenceCase, unusedCapacity } from './management.js';
import { address, identifier, improvement, rowName } from './analysis.js';

const clean = label => label?.replace(/^Decision\s*:\s*/i,'');
const formatLabel = (label,ref,primary) => <>{clean(label) || address(ref,primary)}{label && <small>{address(ref,primary)}</small>}</>;

const needsReview = assessment => ['candidate_limit','inconclusive'].includes(assessment?.assessmentStatus);
const assessmentHeading = assessment => needsReview(assessment) ? 'Further bottleneck assessment recommended' :
  ({single:'Single dominant bottleneck',multiple:'Multiple interacting bottlenecks',unclear:'No economic bottleneck verified'})[assessment.classification];

export function bottleneckSummary(assessment) {
  if (!assessment) return 'Economic bottleneck assessment is pending.';
  if (assessment.classification==='single') return sentenceCase(businessCondition(assessment.primary))+' is the practical bottleneck.';
  if (assessment.classification==='multiple') return sentenceCase(new Intl.ListFormat('en').format(assessment.economic.map(businessCondition)))+' limit performance together.';
  if (assessment.assessmentStatus==='candidate_limit') return 'Several operating constraints are at or near their limits. The current assessment cannot reliably establish their individual economic significance.';
  if (needsReview(assessment)) return 'The available tests do not establish which limits are economically significant. Further assessment is warranted.';
  return assessment.reason || 'The evidence does not establish a clear economic bottleneck.';
}

export function opportunity(assessment) {
  if (!assessment) return 'The relaxation response is being assessed.';
  const focused=assessment.response?.at(-1);
  const together=assessment.coordinated?.at(-1);
  const resource=assessment.illustrative ?? assessment.primary;
  const group=new Intl.ListFormat('en').format((assessment.group ?? []).map(businessCondition));
  const parts=[];
  if (focused?.gain>0) {
    parts.push('Easing '+(resource ? 'the constraint on '+businessCondition(resource) : 'the individual constraint')+' by '+pct(focused.fraction)+' improved the modeled outcome by '+fmt(focused.gain)+
      (assessment.observed ? ', capturing nearly all the gain seen from that change alone.' : '.'));
  }
  if (!assessment.observed && focused?.gain>0 && assessment.furtherPrimary) parts.push('Easing that limit further may offer additional gains.');
  if (together?.gain>0) parts.push('Easing '+(group ? 'the constraints on '+group : 'the constraints')+' together by '+pct(together.fraction)+' improved the modeled outcome by '+
    fmt(together.gain)+'.'+(!assessment.coordinatedObserved ? ' Further coordinated gains may be possible.' : ''));
  if (parts.length) return parts.join(' ');
  if (needsReview(assessment)) {
    const categories = constraintCategories(assessment.candidates);
    const scope = categories.length ? ' Review '+new Intl.ListFormat('en').format(categories)+' as candidates.' : '';
    return 'Additional economic gains have not been quantified. Test targeted changes to individual limits and relevant combinations.'+scope;
  }
  return assessment.reason || 'The tested changes did not establish an improvement.';
}

function constraintNarrative(assessment,metrics) {
  if (needsReview(assessment)) return 'Review the limits closest to their operating thresholds and test which changes would improve the objective. High utilization alone does not establish economic significance.';
  if (!assessment?.economic?.length) return assessment?.reason || 'The available tests have yet to identify a clear economic bottleneck.';
  const names=[...new Set(assessment.economic.map(businessCondition))];
  const primary=assessment.primary && businessCondition(assessment.primary);
  const spare=unusedCapacity(metrics.rows ?? [],assessment);
  return primary ? sentenceCase(primary)+' is the practical bottleneck under current conditions.'+
    (spare ? ' About '+capacityPercent(1-spare.utilization)+' of '+businessCondition(spare)+' remains unused. Improving '+primary+' could put that spare capacity to work.' : '') :
    sentenceCase(new Intl.ListFormat('en').format(names))+' limit performance together. Improving one resource in isolation can leave the others holding back gains.';
}

export function findings(model,outcome,metrics,assessment,objectiveLabel) {
  if (!outcome.optimized) return [];
  const original=outcome.baseline.objective, optimal=outcome.optimized.objective;
  const outcomeText='The '+achievableObjective(clean(objectiveLabel),model.direction)+' is '+fmt(optimal)+'.';
  const comparison=metrics.feasible ? sameValue(original,optimal) ?
    'The confirmed original plan already achieves the optimum.' :
    'That improves on the original plan by '+fmt(improvement(model,original,optimal))+'.' :
    infeasibilityNote(metrics,true)+' Use the feasible optimized plan as the operating baseline.';
  const upside=needsReview(assessment) ?
    'The potential upside is still unknown. Compare targeted changes and combinations before deciding which opportunities merit attention.' :
    opportunity(assessment);
  return [outcomeText+' '+comparison,constraintNarrative(assessment,metrics),upside];
}
const questions=['What is the best achievable outcome under my current constraints?',
  'Which constraints are limiting my performance?','How much could I improve performance by relaxing the limiting constraints?'];

function Table({heads,rows}) {
  return <div className="table-wrap"><table className="aligned-results"><colgroup><col/><col/><col/><col/></colgroup><thead><tr>{heads.map(head=><th scope="col" key={head}>{head}</th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}>{row.map((item,j)=><td key={j}>{item}</td>)}</tr>)}</tbody></table></div>;
}
function Panel({id,title,open,toggle,children}) {
  return <section data-analysis-panel={id}><PanelHeading id={id} title={title} open={open} toggle={toggle}/><div id={id} hidden={!open}>{children}</div></section>;
}
const role = (row,assessment) => conditionPriority(row,assessment)===0 ? 'Bottleneck' :
  row.structural ? 'Structural domain' : row.binding ? 'At limit' : conditionPriority(row,assessment)===1 ? 'Near limit' :
    capacityAvailable(row,assessment) ? 'Available capacity' : 'Within limits';

function constraintGroups(rows) {
  const byCell=Map.groupBy(rows,row=>JSON.stringify([row.ref.sheet,row.ref.cell]));
  return [...byCell.values()].flatMap(group=>{
    const lower=group.find(row=>row.relation==='>=');
    const upper=group.find(row=>row.relation==='<=');
    return group.length===2 && lower?.fixed && upper?.fixed &&
      Number.isFinite(lower.limit) && Number.isFinite(upper.limit) && lower.limit<=upper.limit &&
      Number.isFinite(lower.value) && sameValue(lower.value,upper.value) ? [[lower,upper]] : group.map(row=>[row]);
  });
}

const boundLabel = row => clean(row.name)?.replace(/^(?:minimum|maximum|min|max)\s+/i,'');
const constraintSource = row => typeof row.right==='object' && row.right?.cell ? address(row.right) : null;

export function ConstraintCards({metrics,assessment,primary,variableLabels=[],combineConstraints=true}) {
  const bounds=Map.groupBy(metrics.rows.filter(row=>row.kind!=='constraint'),row=>row.index);
  const constraints=metrics.rows.filter(row=>row.kind==='constraint');
  const cards=[...(combineConstraints ? constraintGroups(constraints) : constraints.map(row=>[row])),...bounds.values()]
    .map(rows=>({rows,priority:Math.min(...rows.map(row=>conditionPriority(row,assessment)))}))
    .sort((a,b)=>a.priority-b.priority);
  const tooltip=row=>(row.binding ? 'Mathematically binding' : 'Mathematically nonbinding')+' · Slack '+fmt(row.slack);
  const status=row=><strong title={tooltip(row)}>{role(row,assessment)}</strong>;
  return <div className="constraint-cards">
    {cards.map(({rows,priority})=>{
      const row=rows[0];
      const combined=row.kind==='constraint' && rows.length===2;
      const available=combined ? priority===2 && capacityAvailable(rows[1],assessment) : capacityAvailable(row,assessment);
      const tone=priority===0 ? 'bottleneck' : available ? 'available' : 'neutral';
      if (row.kind==='constraint' && !combined) return <article className="constraint-card" data-condition-tone={tone} key={identifier(row)} title={tooltip(row)}>
      <header><span>{clean(row.name) || address(row.ref,primary)}
        {row.name && <small>{address(row.ref,primary)}</small>}</span>{status(row)}</header>
      {constraintSource(row) && <small>Limit source: {constraintSource(row)}</small>}
      {row.utilization!=null && <meter min="0" max="1" value={row.utilization} aria-label={'Utilization of '+rowName(row,primary)}/>}
      <p>{operational(row.value)} {row.utilization!=null ? '/' : ({'<=':'≤','>=':'≥','=':'='})[row.relation]} {operational(row.limit)} · {
        row.relation==='=' ? 'Residual '+operational(Math.abs(row.slack)) : row.relation==='>=' ?
          'Above minimum '+operational(row.slack) : operational(row.slack)+' remaining'}</p>
    </article>;
      const {index}=row;
      const lower=combined ? rows[0] : rows.find(item=>item.kind==='lower');
      const upper=combined ? rows[1] : rows.find(item=>item.kind==='upper');
      const ranged=lower && upper && upper.limit>lower.limit;
      const fill=ranged ? Math.max(0,Math.min(100,(row.value-lower.limit)*100/(upper.limit-lower.limit))) : 0;
      const label=combined ? boundLabel(lower) && boundLabel(lower).toLowerCase()===boundLabel(upper)?.toLowerCase()
        ? boundLabel(lower) : 'Model quantity' : clean(variableLabels[index]) || 'Decision variable';
      const position=rows.some(item=>item.slack < -1e-6) ? 'Outside limits' : lower?.binding && upper?.binding ? 'At minimum and maximum' :
        lower?.binding ? 'At minimum' : upper?.binding ? 'At maximum' : 'Within limits';
      const economic=combined && rows.filter(item=>conditionPriority(item,assessment)===0)
        .map(item=>item===lower ? 'minimum' : 'maximum');
      return <article className="constraint-card" data-condition-tone={tone}
        key={combined ? rows.map(identifier).join('+') : 'bound-'+index}>
        <header><span>{label}<small>{combined ? address(row.ref) : address(row.ref,primary)}{row.structural ? ' · Structural domain' : ''}</small></span>
          {combined ? <strong>{position}</strong> : status(rows.find(item=>conditionPriority(item,assessment)===priority))}</header>
        {ranged && <div className="bound-track" role="img" aria-label={operational(row.value)+' between '+operational(lower.limit)+' and '+operational(upper.limit)}>
          <span style={{left:fill+'%'}}/></div>}
        <p>{lower ? 'Min '+operational(lower.limit) : 'No minimum'} · <strong>{operational(row.value)} optimal</strong> · {upper ? 'Max '+operational(upper.limit) : 'No maximum'}</p>
        {!row.structural && <small>{rows.map(item=><span key={identifier(item)} title={tooltip(item)}>{item===lower ? 'Above minimum ' : 'Below maximum '}{operational(item.slack)}{' · '}</span>)}</small>}
        {Boolean(economic?.length) && <p><strong>Verified bottleneck: {new Intl.ListFormat('en').format(economic)}</strong></p>}
        {combined && rows.map(item=><small className="constraint-bound-source" key={identifier(item)}>
          {item===lower ? 'Minimum' : 'Maximum'}: {clean(item.name) || 'Constraint '+(item.index+1)}
          {constraintSource(item) && ' · '+constraintSource(item)}
        </small>)}
      </article>;
    })}
  </div>;
}

export function BottleneckAssessment({assessment,primary}) {
  return <>{assessment && <h3>{assessmentHeading(assessment)}</h3>}
      {Boolean(assessment?.economic?.length) && <ul className="economic-limits">{assessment.economic.map(row=><li key={identifier(row)}>
        <span>{sentenceCase(businessCondition(row))}<small>{address(row.ref,primary)}</small></span>
        <strong>{role(row,assessment)}{row.kind==='lower' || row.relation==='>=' ? ' · Minimum commitment' : ''}</strong>
      </li>)}</ul>}
      {assessment && <p>{assessment.classification==='unclear' ? bottleneckSummary(assessment,primary) :
        assessment.classification==='single' ? 'The tests support focusing first on this limit.' : 'Consider coordinated changes because these limits can hold back improvement together.'}</p>}</>;
}

function roundTicks(maximum) {
  const span=maximum/6;
  const magnitude=10**Math.floor(Math.log10(span));
  const step=[1,2,2.5,5,10].map(unit=>unit*magnitude).find(value=>value>=span);
  return Array.from({length:Math.floor(maximum/step+1e-12)+1},(_,i)=>i*step);
}

const tickLabel=new Intl.NumberFormat('en-US',{notation:'compact',maximumSignificantDigits:4});

export function ResponseChart({assessment,discrete=false}) {
  const coordinated=assessment?.coordinated ?? [];
  const dual=coordinated.length && coordinated.every(item=>item.individualGain != null);
  const matched=dual ? coordinated.map(item=>({...item,gain:item.individualGain})) : [];
  const individual=[...new Map([...(assessment?.response ?? []),...matched].map(item=>[item.fraction,item])).values()]
    .sort((a,b)=>a.fraction-b.fraction);
  const series=[...individual,...coordinated].filter(item=>item.gain != null);
  if (series.length<2) return null;
  const maxX=Math.max(...series.map(item=>item.fraction),1e-8);
  const maxY=Math.max(...series.map(item=>item.gain),1e-8);
  const xy=item=>[80+345*item.fraction/maxX,134-94*item.gain/maxY];
  const line=list=>list.map(item=>xy(item).join(',')).join(' ');
  const label='Verified objective improvement by constraint relaxation';
  const endpoint=assessment?.observed?.upper;
  const focused=individual.find(item=>item.fraction===endpoint) ?? individual.at(-1);
  const method='Points show verified samples. An endpoint without an observed transition shows a tested opportunity within the exploration range.'+
    ' Lines connect samples as visual guides.'+
    (dual ? ' The shaded area shows the difference at matching tested levels.' : '');
  const annotation=(item,name,color,offset)=>{
    if (!item || item.gain<=0) return null;
    const [x,y]=xy(item);
    return <g fill={color}>
      <circle cx={x} cy={y} r="3.5"/>
      <text x={Math.max(84,Math.min(x,415))} y={y+offset} textAnchor={x>235 ? 'end' : 'start'}
        stroke="white" strokeWidth="3" paintOrder="stroke" className="chart-note">{name} +{fmt(item.gain)} at {pct(item.fraction)}</text>
    </g>;
  };
  return <figure className="relaxation-chart">
    <svg viewBox="0 0 465 178" className="curve compact-curve" role="img" aria-label={label}>
      <title>{method}</title>
      <path d="M80 32V134H425" stroke="currentColor" fill="none"/>
      <text x="4" y="16">Objective improvement</text><text x="253" y="170" textAnchor="middle">Limit relaxation</text>
      {roundTicks(maxY).map(gain=>{
        const [,y]=xy({fraction:0,gain});
        return <g key={gain}><path d={'M76 '+y+'H80'} stroke="currentColor"/>
          <text x="72" y={y+4} textAnchor="end">{tickLabel.format(gain)}</text></g>;
      })}
      {roundTicks(maxX).map(fraction=>{
        const [x]=xy({fraction,gain:0});
        return <g key={fraction}><path d={'M'+x+' 134v4'} stroke="currentColor"/>
          <text x={x} y="152" textAnchor="middle">{pct(fraction)}</text></g>;
      })}
      {Boolean(dual) && <polygon points={line(coordinated)+' '+line([...matched].reverse())} fill="#cdebe5"/>}
      {[[individual,'#315674','Individual'],[coordinated,'#087167','Coordinated']].map(([data,color,name])=>
        <g key={name}>{data.length>0 && <polyline points={line(data)} stroke={color} strokeWidth="2" strokeDasharray={discrete ? '4 3' : undefined} fill="none"/>
          }{data.map((item,index)=>{const [x,y]=xy(item);return <circle key={item.fraction} cx={x} cy={y}
            r={index===data.length-1 ? 4 : 7} fill={index===data.length-1 ? color : 'transparent'}><title>{name+' '+item.fraction*100+'% · '+item.gain}</title></circle>;})}</g>)}
      {annotation(focused,'Individual','#315674',focused?.gain/maxY>.2 && coordinated.length ? 15 : -9)}
      {annotation(coordinated.at(-1),'Coordinated','#087167',-13)}
    </svg>
    <figcaption>
      {Boolean(individual.length) && assessment.illustrative && <span className="chart-series" data-series="individual"><strong>Individual</strong> · {conditionLabel(assessment.illustrative)} alone</span>}
      {coordinated.length>0 && <span className="chart-series" data-series="coordinated"><strong>Coordinated</strong> · {assessment.group.map(conditionLabel).join(', ')}.</span>}
      {coordinated.length>0 && !assessment.coordinatedObserved && <small>Further coordinated improvement may be possible.</small>}
      {!coordinated.length && assessment.furtherPrimary && <small>Further improvement may be possible.</small>}
    </figcaption>
  </figure>;
}

export default function AnalysisPanels({result,assessment,analysisStatus,primary,open,toggle,actions,setActions,advisor,requestAdvice,actionsReview,managementObjective,setManagementObjective}) {
  const {model,outcome,metrics,objectiveLabel,variableLabels,objectiveRef}=result??{};
  const solution=outcome?.optimized;
  const gain=solution && (sameValue(outcome.baseline.objective,solution.objective) ? 0 : improvement(model,outcome.baseline.objective,solution.objective));
  const percent=solution && metrics.feasible && outcome.baseline.objective>0 ? gain/outcome.baseline.objective : null;
  const insights=solution ? findings(model,outcome,metrics,assessment,result.interpretation?.objective ?? objectiveLabel) : [];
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
      <ResponseChart assessment={assessment} discrete={model?.variables.some(item=>item.type!=='continuous')}/> :
      <p>{assessment ? opportunity(assessment) : 'Verified relaxation results will appear here.'}</p>)}
    {panel('insights','Discover Insights',insights.length ? questions.map((question,i)=>
      <article key={question} className="discovery-item"><strong>{question}</strong><p>{insights[i]}</p></article>) : <p>Run optimization to generate insights.</p>)}
    {panel('advisor','AI Management Advisor', <>
      <form className="perspective-form" onSubmit={event=>{event.preventDefault();requestAdvice();}}>
        <label className="perspective-context">Strategic objectives or business context (optional)
          <textarea aria-label="Management objective" rows="2" maxLength={600} value={managementObjective}
            onChange={event=>setManagementObjective(event.target.value)}/>
        </label>
        <IconAction type="submit" icon={advisor.pending ? 'loading' : 'sparkle'} label="Generate AI Advice"
          aria-busy={Boolean(advisor.pending)} disabled={!solution || advisor.pending || Boolean(analysisStatus)}>Generate AI Advice</IconAction>
      </form>
      {advisor.error && <p role="alert">{advisor.error}</p>}
      {advisor.previous && <details><summary>Previous saved advice</summary><p>Regenerate advice for the current analysis.</p>
        <AdvisorNarrative sections={advisor.previous}/></details>}
      <AdvisorNarrative sections={advisor.sections}/>
      {advisor.fallback && <div aria-label="Deterministic management summary"><h3>Management summary (non-AI fallback)</h3>
        <AdvisorNarrative sections={advisor.fallback}/></div>}
      <label className="management-actions">Management Actions<textarea aria-label="Management Actions" value={actions} maxLength={16000} onChange={event=>setActions(event.target.value)}/></label>
      {actions && actionsReview && <p>These actions were recorded before the current model changes.</p>}
    </>)}
  </div>;
}
