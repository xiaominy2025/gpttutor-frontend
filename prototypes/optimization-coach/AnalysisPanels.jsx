import React from 'react';
import { PanelHeading } from './scenario-ui/PanelHeading.jsx';
import { formatExcelValue } from './scenario-ui/excel-display.js';
import { address, improvement, rowName } from './analysis.js';

export const fmt = (value, digits = 4) => value == null ? '—' : formatExcelValue(value, '#,##0' + (digits ? '.' + '#'.repeat(digits) : ''));
export function findings(model, outcome, metrics, assessment, primary) {
  if (!outcome.optimized) return [];
  const original = outcome.baseline.objective, optimal = outcome.optimized.objective;
  const gain = improvement(model, original, optimal);
  const bound = metrics.rows.filter(item => item.binding);
  const spare = metrics.rows.length - bound.length;
  const best = assessment?.response?.filter(item => item.gain !== undefined).reduce((a,b) => b.gain > a.gain ? b : a);
  return [
    'The proven ' + (model.direction === 'minimize' ? 'minimum' : 'maximum') + ' is ' + fmt(optimal) + '. ' +
      (metrics.feasible ? 'Improvement from the feasible original decision is ' + fmt(gain) + '.' :
        'The original decision has objective ' + fmt(original) + ' and violates at least one condition.'),
    bound.length + ' conditions are binding and ' + spare + ' are nonbinding at the optimum. ' +
      (assessment?.primary ? rowName(assessment.primary, primary) + ' had the largest verified gain in the individual 5% comparison.' :
        assessment?.reason ?? 'Economic bottleneck assessment is pending.'),
    best ? 'Relaxing ' + rowName(assessment.primary, primary) + ' to ' + fmt(best.limit) +
      ' improved the objective by ' + fmt(best.gain) + ' in the sampled range. An exact transition has not been established.' :
      assessment?.reason ?? 'The relaxation response is being assessed.',
  ];
}
const questions = ['What is the best achievable outcome under my current constraints?',
  'Which constraints are limiting my performance?', 'How much could I improve performance by relaxing the primary constraint?'];

function Table({ heads, rows }) {
  return <div className="table-wrap"><table><thead><tr>{heads.map(head => <th scope="col" key={head}>{head}</th>)}</tr></thead>
    <tbody>{rows.map((row,i) => <tr key={i}>{row.map((item,j) => <td key={j}>{item}</td>)}</tr>)}</tbody></table></div>;
}

function Panel({ id, title, open, toggle, children }) {
  return <section><PanelHeading id={id} title={title} open={open} toggle={toggle}/>
    <div id={id} hidden={!open}>{children}</div></section>;
}

function ResponseChart({ response }) {
  const samples = response.filter(item => item.objective !== undefined);
  if (samples.length < 2) return null;
  const min = Math.min(...samples.map(item => item.objective));
  const hi = Math.max(...samples.map(item => item.objective));
  const xy = item => [85 + 335 * item.fraction / .20, 114 - 90 * (item.objective - min) / (hi - min || 1)];
  return <figure>
    <svg viewBox="0 0 460 155" className="curve" role="img" aria-label="Sampled optimal objective by percentage relaxation">
      <path d="M85 15V114H420" stroke="currentColor" fill="none"/>
      <text x="5" y="22">Objective</text>
      <text x="6" y="42">{fmt(hi, 1)}</text>
      <text x="6" y="113">{fmt(min, 1)}</text>
      <text x="82" y="136">0%</text><text x="388" y="136">20%</text>
      {samples.map(item => { const [x,y] = xy(item); return <circle key={item.fraction} cx={x} cy={y} r="4" fill="#087167">
        <title>{fmt(item.fraction * 100)}%: {fmt(item.objective)}</title></circle>; })}
    </svg>
    <figcaption>Objective at tested constraint relaxations</figcaption>
  </figure>;
}

export default function AnalysisPanels({ result, assessment, analysisStatus, primary, open, toggle, actions, setActions, advisor, requestAdvice, actionsReview }) {
  const { model, outcome, metrics, objectiveLabel, variableLabels } = result ?? {};
  const solution = outcome?.optimized;
  const gain = solution && improvement(model, outcome.baseline.objective, solution.objective);
  const percent = solution && metrics.feasible && outcome.baseline.objective > 0 && gain / outcome.baseline.objective;
  const insights = solution ? findings(model, outcome, metrics, assessment, primary) : [];
  const panel = (key,title,children) => <Panel id={'optimization-'+key} title={title} open={open[key]} toggle={() => toggle(key)}>{children}</Panel>;
  return <div className="optimization-analysis">
    <div>
      {panel('results','Optimization Results',!outcome ? <p>Run the economic model to see results.</p> : <>
        <p><strong>{solution ? 'Proven optimal solution' : outcome.status === 'uncertain' ? 'Solve unsuccessful or optimum unverified' : outcome.status}</strong>{outcome.solverStatus && ' · '+outcome.solverStatus}</p>
        {solution && <><p>{objectiveLabel} · {model.direction === 'maximize' ? 'Maximize' : 'Minimize'}</p>
          <Table heads={['Original objective','Optimal objective','Improvement']} rows={[[fmt(outcome.baseline.objective),fmt(solution.objective),
            metrics.feasible ? fmt(gain) + (percent !== false && percent != null ? ' ('+fmt(percent*100,2)+'%)' : '') : 'Original decision is infeasible']]}/>
          <Table heads={['Decision variable','Original','Optimized','Change']} rows={model.variables.map((item,i) => [
            variableLabels[i] ? variableLabels[i]+' · '+address(item,primary) : address(item,primary),fmt(item.original),
            fmt(solution.variables[i],item.type === 'continuous' ? 4 : 0),fmt(solution.variables[i]-item.original)])}/></>}
      </>)}
      {panel('insights','Discover Insights',insights.length ? questions.map((question,i) =>
        <article key={question} className="discovery-item"><strong>{question}</strong><p>{insights[i]}</p></article>) : <p>Run optimization to generate insights.</p>)}
    </div>
    <div>
      {panel('constraints','Constraint Analysis', solution ? <Table heads={['Condition','Model value','Limit','Slack / surplus','Status','Utilization','Gain at 5%']} rows={metrics.rows.map(row => [
        rowName(row,primary)+(row.source ? ' · '+address(row.source,primary) : ''),fmt(row.value),fmt(row.limit),fmt(row.slack),
        (row.binding ? 'Binding' : 'Nonbinding')+(row.structural ? ' · structural' : ''),
        row.utilization == null ? '—' : fmt(row.utilization*100,1)+'%',
        fmt(assessment?.comparisons?.find(item => item.row.kind === row.kind && item.row.index === row.index)?.gain)])}/> : <p>Optimization results are required.</p>)}
      {panel('debottleneck','Debottlenecking Analysis', <><p>Initial comparison: individual 5% relaxations of positive, fixed limits. Equality, nonpositive and binary-domain limits are excluded.</p>
        {analysisStatus && <p role="status">{analysisStatus}</p>}{assessment?.reason && <p>{assessment.reason}</p>}
        {assessment?.primary && <><p><strong>{rowName(assessment.primary,primary)}</strong></p>
          <p>Sampled relaxation range: 0–20%. An exact effective range or transition has not been established.</p>
          <ResponseChart response={assessment.response}/>
          <Table heads={['Relaxation','Limit','Optimal objective','Improvement']} rows={assessment.response.map(item => [fmt(item.fraction*100)+'%',fmt(item.limit),fmt(item.objective),fmt(item.gain)])}/></>}
        {assessment?.comparisons?.length > 0 && <details><summary>Individual relaxation comparisons</summary>
          <Table heads={['Condition','Tested limit','Improvement']} rows={assessment.comparisons.map(item => [rowName(item.row,primary),fmt(item.limit),fmt(item.gain)])}/></details>}
      </>)}
      {panel('advisor','AI Management Advisor', <>
        <button type="button" disabled={!solution || advisor.pending || Boolean(analysisStatus)} onClick={requestAdvice}>{advisor.pending ? 'Generating…' : 'Generate management advice'}</button>
        {advisor.error && <p role="alert">{advisor.error}</p>}
        {advisor.previous && <details><summary>Previous saved advice</summary><p>Regenerate advice for the current analysis.</p>
          {advisor.previous.map(([heading,text]) => <article key={heading}><h3>{heading}</h3><p>{text}</p></article>)}</details>}
        {advisor.sections?.map(([heading,text]) => <article key={heading}><h3>{heading}</h3><p>{text}</p></article>)}
        <label className="management-actions">Management Actions<textarea aria-label="Management Actions" value={actions} maxLength={16000} onChange={event => setActions(event.target.value)}/></label>
        {actions && actionsReview && <p>These actions were recorded before the current model changes.</p>}
      </>)}
    </div>
  </div>;
}
