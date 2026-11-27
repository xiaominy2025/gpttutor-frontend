import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatExcelValue } from '../excel-display.js';
import { decisionEvidence } from './decision-evidence.js';
import DecisionSupport from './DecisionSupport.jsx';
import SensitivityRanking from './SensitivityRanking.jsx';
import { likelihood, outcomeDomain } from './result-exploration.js';
import { economicDisplay } from './presentation.js';
import { OutcomeHistogram } from './OutcomeHistogram.jsx';

const left = 95, right = 435, top = 20, bottom = 150;
const money = (value, format) => formatExcelValue(value, format);
const tickNumber = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 3 });
const probability = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 });
const tickFormat = (value, format) => Math.abs(value) >= 1e5 && !format?.includes('%')
  ? (value < 0 ? '-' : '') + (format?.match(/[$€£¥]/)?.[0] ?? '') + tickNumber.format(Math.abs(value)) : money(value, format);

function domain(minimum, maximum) {
  const scale = Math.max(Math.abs(minimum), Math.abs(maximum)) || 1;
  let low = minimum / scale, high = maximum / scale;
  if (low === high) { low -= .05; high += .05; }
  return {
    ratio: value => (value / scale - low) / (high - low),
    ticks: [minimum, minimum / 2 + maximum / 2, maximum].filter((n, i, list) => list.indexOf(n) === i),
  };
}

function DecisionChart({ comparisons, series, target, outputFormat, decisionFormat, decisionLabel, outputLabel }) {
  const xDomain = domain(comparisons[0].value, comparisons.at(-1).value);
  const yDomain = domain(Math.min(...series.map(({ outcomes }) => outcomes[0])),
    Math.max(...series.map(({ outcomes }) => outcomes.at(-1))));
  const x = value => left + xDomain.ratio(value) * (right - left);
  const y = value => bottom - yDomain.ratio(value) * (bottom - top);
  const tickValues = comparisons.filter((_, index) => index === comparisons.length - 1 ||
    index % Math.ceil(comparisons.length / 5) === 0);
  const point = (value, outcome) => x(value) + ',' + y(outcome);
  const band = [...comparisons.map(({ value, high }) => point(value, high)),
    ...comparisons.map(({ value, low }) => point(value, low)).reverse()];
  return <figure>
    <figcaption>Decision de-risking</figcaption>
    <svg viewBox="0 0 480 212" role="img" aria-label="Expected outcome line and percentile band across evaluated decision values">
      <polygon className="band" points={band.join(' ')}/>
      <polyline className="mean" points={comparisons.map(({ value, mean }) => point(value, mean)).join(' ')}/>
      {comparisons.map(({ value, mean }) => <circle className="frequency" key={value} cx={x(value)} cy={y(mean)} r="3"/>)}
      {target !== null && yDomain.ratio(target) >= 0 && yDomain.ratio(target) <= 1 &&
        <line className="target" x1={left} x2={right} y1={y(target)} y2={y(target)}/>}
      <path className="axis" d={`M${left} ${top}V${bottom}H${right}`}/>
      {yDomain.ticks.map(value => <text key={value} x={left - 8} y={y(value) + 4} textAnchor="end">{tickFormat(value, outputFormat)}</text>)}
      {tickValues.map(({ value }) => <text key={value} x={x(value)} y="170" textAnchor="middle">{tickFormat(value, decisionFormat)}</text>)}
    </svg>
    <div className="simulation-axis-label">{decisionLabel}</div>
    <p className="note">Vertical scale: {outputLabel}. Solid line: expected outcome. Shading: percentile range. Dashed line: target when in view.</p>
  </figure>;
}

export function SimulationViewControls({ view, setView, outputLabel, outputFormat, outcomes }) {
  const [confidenceDraft, setConfidenceDraft] = useState(null);
  const confidence = view.mode !== 'likelihood';
  const update = (field, value) => setView(prior => ({ ...prior, [field]: value }));
  const changeConfidence = value => {
    if (/^\d+$/.test(value) && Number(value) >= 50 && Number(value) <= 99) update('coverage', Number(value));
  };
  const min = outcomes[0], max = outcomes.at(-1);
  const axis = outcomeDomain(min, max);
  const factor = outputFormat?.includes('%') ? 100 : 1;
  const units = factor === 100 ? '%' : outputFormat?.match(/[$€£¥]/)?.[0];
  const targetLabel = outputLabel + ' target' + (units ? ' (' + units + ')' : '');
  const [targetDraft, setTargetDraft] = useState(null);
  const target = view.targetText === '' ? null : Number(view.targetText);
  const setTarget = value => setView(prior => ({ ...prior, targetText:value, targetCustom:true }));
  const number = target === null ? '' : economicDisplay(target, outputFormat?.includes('%') ? '%' : '', false).replace('%','');
  const position = target === null ? .5 : Math.min(1, Math.max(0, axis.position(target)));
  return <div className="simulation-exploration" role="group" aria-label="Likelihood and confidence analysis">
    <label><input type="radio" name="simulation-analysis" checked={confidence}
      onChange={() => update('mode','confidence')}/> Confidence Analysis</label>
    <label className="explore-label" htmlFor="simulation-coverage"
      data-tooltip="Central percentile coverage of simulated outcomes.">Confidence level</label>
    <div className="confidence-input">
      <button type="button" aria-label="Decrease confidence level" disabled={!confidence || view.coverage <= 50}
        onClick={() => { setConfidenceDraft(null); update('coverage',view.coverage-1); }}>−</button>
      <div><input id="simulation-coverage" type="number" min="50" max="99" step="1" disabled={!confidence}
        aria-invalid={confidenceDraft !== null && !(/^\d+$/.test(confidenceDraft) && +confidenceDraft >= 50 && +confidenceDraft <= 99)}
        value={confidenceDraft ?? view.coverage} onBlur={() => setConfidenceDraft(null)}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        onChange={event => { setConfidenceDraft(event.target.value); changeConfidence(event.target.value); }}/><span>%</span></div>
      <button type="button" aria-label="Increase confidence level" disabled={!confidence || view.coverage >= 99}
        onClick={() => { setConfidenceDraft(null); update('coverage',view.coverage+1); }}>+</button>
    </div>
    <label><input type="radio" name="simulation-analysis" checked={!confidence}
      onChange={() => update('mode','likelihood')}/> Likelihood Analysis</label>
    <label className="explore-label" htmlFor="simulation-target">{targetLabel}</label>
    <input id="simulation-target" type="text" inputMode="decimal" disabled={confidence} value={targetDraft ?? number}
      onBlur={() => setTargetDraft(null)} onChange={event => {
        const input = event.target.value.slice(0,100);
        setTargetDraft(input);
        const numeric = input.replaceAll(',','').replace('−','-');
        const value = Number(numeric) / factor;
        if (!numeric || Number.isFinite(value)) setTarget(numeric ? String(value) : '');
      }}/>
    <div className="simulation-target-slider">
      <input type="range" min="0" max="1000" step="1" value={Math.round(position*1000)}
        disabled={confidence || axis.constant} aria-label={outputLabel + ' target slider'}
        aria-valuetext={target === null ? 'No target' : money(target, outputFormat)}
        onChange={event => { setTargetDraft(null); setTarget(String(axis.value(Number(event.currentTarget.value)/1000))); }}/>
      <div><span>{economicDisplay(min, outputFormat)}</span><span>{economicDisplay(max, outputFormat)}</span></div>
    </div>
  </div>;
}

export default function SimulationResults({ result, outputLabel, outputFormat, decisionLabel, decisionFormat, uncertaintyLabels, view, setView, support }) {
  const { coverage, selected, direction } = view;
  const { slots } = support;
  const evidence = useMemo(() => decisionEvidence(result, view, outputLabel, uncertaintyLabels, decisionLabel),
    [result, view, outputLabel, uncertaintyLabels, decisionLabel]);
  const format = value => money(value, outputFormat);
  const alt = value => value === null ? 'Workbook reference' : money(value, decisionFormat);
  const chance = value => value === null ? '—' : probability.format(value);
  const runInfo = <p className="note">{result.draws.toLocaleString()} simulation runs completed</p>;

  if (!evidence) return <>
    {slots.simulationOutcome && createPortal(<div id="simulation-results">
      <h3>Simulation incomplete</h3>{runInfo}
      <p role="alert">Some trials did not produce a finite numerical outcome. Statistics and decision bands are withheld for this run.</p>
      <ul>{result.series.map(({ value, invalid }) => <li key={value ?? 'reference'}>
        {decisionLabel ? alt(value) + ' · ' : ''}{invalid.toLocaleString()} of {result.draws.toLocaleString()} trials invalid
      </li>)}</ul>
    </div>, slots.simulationOutcome)}
    <DecisionSupport {...support}/>
  </>;

  const { alternatives: comparisons, target } = evidence;
  const { mean, low, high } = comparisons[selected];
  const distribution = <OutcomeHistogram outcomes={result.series[selected].outcomes} {...{mean, low, high, target, coverage, format}}
    mode={view.mode} label={outputLabel} draws={result.draws} ticks={value => economicDisplay(value, outputFormat)}
    decision={decisionLabel ? (result.series.length === 1 ? 'Current decision · ' : '') + decisionLabel + ' ' + alt(comparisons[selected].value) : null}/>;
  const decisionChart = decisionLabel && result.series.length > 1 && <DecisionChart series={result.series} {...{ comparisons, target, outputFormat, decisionFormat, decisionLabel, outputLabel }}/>;
  const charts = <div className="simulation-plots">{distribution}{decisionChart}</div>;
  const analysis = view.mode === 'likelihood' ? {mode:'Likelihood Analysis', ...(target === null ? {} : likelihood(result.series[selected].outcomes,target))} : {mode:'Confidence Analysis'};

  return <>
    {slots.simulationOutcome && createPortal(<div id="simulation-results" className="simulation-preview">
      {decisionChart && <label>Displayed decision · {decisionLabel}<select aria-label="Displayed decision alternative" value={selected}
        onChange={event => {
          const next = Number(event.target.value);
          setView(prior => ({ ...prior, selected:next,
            targetText:prior.targetCustom ? prior.targetText : String(comparisons[next].mean) }));
        }}>
        {comparisons.map(({ value }, index) => <option key={value} value={index}>{alt(value)}</option>)}
      </select></label>}
      <div className="simulation-plots">{distribution}</div>
    </div>, slots.simulationOutcome)}
    {slots.simulationSensitivity && createPortal(<>
      <p className="note">Independent of selected confidence level and target.</p>
      {support.sensitivityPreview ?? <SensitivityRanking scores={result.series[selected].sensitivity} labels={uncertaintyLabels}/>}
    </>, slots.simulationSensitivity)}
    {slots.simulationDecision && createPortal(decisionChart ? <div className="simulation-preview">
      <div className="simulation-plots">{decisionChart}</div>
      <div className="table-wrap"><table className="mapping-table compact-mapping">
        <caption>Decision trade-offs</caption>
        <thead><tr><th scope="col">{decisionLabel}</th><th scope="col">Expected outcome</th>
          <th scope="col">{coverage}% lower to upper outcome</th><th scope="col">Chance of meeting target</th></tr></thead>
        <tbody>{comparisons.map(({ value, mean, low, high, probability: reached }) => <tr key={value}>
          <th scope="row">{alt(value)}</th><td>{format(mean)}</td><td>{direction === 'max' ? <strong>{format(low)}</strong> : format(low)} to {direction === 'min' ? <strong>{format(high)}</strong> : format(high)}</td><td>{chance(reached)}</td>
        </tr>)}</tbody>
      </table><p className="note">The emphasized endpoint is the adverse outcome bound for the selected objective direction.</p></div>
    </div> : <p className="note">{decisionLabel ? 'Enter alternatives to compare decisions.' : 'Map a decision input to compare alternatives.'}</p>, slots.simulationDecision)}
    <DecisionSupport {...support} {...{ evidence, format, chance, charts, analysis }} alternative={alt}/>
  </>;
}
