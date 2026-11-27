import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatExcelValue } from '../excel-display.js';
import { decisionEvidence } from './decision-evidence.js';
import DecisionSupport from './DecisionSupport.jsx';
import { likelihood, outcomeDomain } from './result-exploration.js';
import { economicDisplay } from './presentation.js';
import { OutcomeHistogram } from './OutcomeHistogram.jsx';
import { ConfidenceInput } from './DecisionConfidenceChart.jsx';

const money = (value, format) => formatExcelValue(value, format);
const probability = new Intl.NumberFormat('en', { style:'percent', maximumFractionDigits:2 });
export function SimulationViewControls({ view, setView, outputLabel, outputFormat, outcomes }) {
  const confidence = view.mode !== 'likelihood';
  const update = (field, value) => setView(prior => ({ ...prior, [field]: value }));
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
    <ConfidenceInput id="simulation-coverage" coverage={view.coverage} disabled={!confidence}
      onChange={value=>update('coverage',value)}/>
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

export default function SimulationResults({ result, outputLabel, outputFormat, decisionLabel, decisionFormat, uncertaintyLabels, view, support }) {
  const { coverage, selected } = view;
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
  const charts = <div className="simulation-plots">{distribution}{support.decisionChart}</div>;
  const analysis = view.mode === 'likelihood' ? {mode:'Likelihood Analysis', ...(target === null ? {} : likelihood(result.series[selected].outcomes,target))} : {mode:'Confidence Analysis'};

  return <>
    {slots.simulationOutcome && createPortal(<div id="simulation-results" className="simulation-preview">
      <div className="simulation-plots">{distribution}</div>
    </div>, slots.simulationOutcome)}
    {slots.simulationSensitivity && createPortal(<>
      <p className="note">Independent of selected confidence level and target.</p>
      {support.sensitivityChart}
    </>, slots.simulationSensitivity)}
    <DecisionSupport {...support} {...{ evidence, format, chance, charts, analysis }}
      insightFormat={value=>economicDisplay(value,outputFormat)} targetCustom={view.targetCustom}
      targetLikelihood={target===null ? null : likelihood(result.series[selected].outcomes,target).atOrAbove} alternative={alt}/>
  </>;
}
