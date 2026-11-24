import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { compactValue, exactValue, matchReferenceScenario, performanceDirection,
  scenarioCurveColor, scenarioCurveRegions, zeroCrossings } from './analytical-display.js';
import { incrementalProfit, sensitivitySampler } from './current-sensitivity.js';
import { OutcomeScale, ScenarioLegend, scenarioColor } from './WhatIfWorkspace.jsx';
import IconAction from './IconAction.jsx';
import { decisionValue, evaluateAlternativeScenarios, updateDecisionRange } from './de-risking.js';

const originalName = 'Original Decision';
const alternativeName = 'Alternative Decision';
const position = ([low, high], value) => high === low ? .5 : (value - low) / (high - low);
const percent = (fraction) => fraction * 100 + '%';
const formatter = (format) => (value) => compactValue(value, format);

function colorRuns(points, region) {
  const runs = [];
  for (const [i, next] of points.slice(1).entries()) {
    const prior = points[i];
    const color = scenarioCurveColor((prior.x + next.x) / 2, region);
    if (runs.at(-1)?.color === color) runs.at(-1).points.push(next);
    else runs.push({ color, points: [prior, next] });
  }
  return runs;
}

function DecisionSlider({ input, original, decision, change, format }) {
  const [draft, setDraft] = useState({});
  const [invalid, setInvalid] = useState(null);
  const [showIncrement, setShowIncrement] = useState(false);
  const display = (value) => compactValue(value, format, Number.isInteger(decision.step) && Number.isInteger(original) ? 'integer' : 'continuous');
  const range = [decision.min, decision.max];
  const ready = range.every(Number.isFinite);
  const included = ready && original >= range[0] && original <= range[1];
  const read = (key) => draft[key] ?? decision[key] ?? '';
  function commitEndpoint(key) {
    if (draft[key] === undefined) return;
    const parse = (field) => String(read(field)).trim() === '' ? NaN : Number(read(field));
    const next = updateDecisionRange(decision, parse('min'), parse('max'), original);
    if (!next) { setInvalid(key); return; }
    change(next);
    setDraft({});
    setInvalid(null);
  }
  function commitStep() {
    if (draft.step === undefined) return;
    const step = draft.step.trim() === '' ? null : Number(draft.step);
    if (step !== null && (!Number.isFinite(step) || step <= 0)) { setInvalid('step'); return; }
    const next = { ...decision, step };
    const value = ready ? decisionValue(next, decision.value, original) : decision.value;
    if (value === null) { setInvalid('step'); return; }
    change({ ...next, value });
    setDraft((prior) => ({ ...prior, step: undefined }));
    setInvalid(null);
  }
  const endpoint = (key, label) => <input type="number" step="any" value={read(key)} aria-label={input.title + ' ' + label}
    aria-invalid={invalid === key} placeholder={label} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
    onBlur={() => commitEndpoint(key)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>;
  return <div className="decision-slider-row">
    <div className="decision-slider-heading"><strong>{input.title}</strong>
      <IconAction icon="pencil" label={'Adjust increment for ' + input.title} aria-expanded={showIncrement}
        onClick={() => setShowIncrement((prior) => !prior)}/>
    </div>
    <div className="decision-unified">
      {endpoint('min', 'Minimum')}
      <div className="decision-track" data-ready={ready}>
        {included && <span className="decision-original" style={{ left: percent(position(range, original)) }}
          title={exactValue(original, format)}>{display(original)}<i aria-hidden="true"/></span>}
        <input type="range" aria-label={input.title + ' alternative slider'} min={decision.min ?? 0} max={decision.max ?? 1}
          step="any" value={decision.value} disabled={!ready} aria-valuetext={exactValue(decision.value, format)}
          onKeyDown={(event) => {
            if (!decision.step || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            const delta = ['ArrowUp', 'ArrowRight'].includes(event.key) ? decision.step : -decision.step;
            change({ ...decision, value: decisionValue(decision, decision.value + delta, original) });
          }} onChange={(event) => {
            const raw = Number(event.target.value);
            change({ ...decision, value: decisionValue(decision, raw, original) });
          }}/>
        {ready && <output className="decision-alternative" aria-label={input.title + ' alternative value'} data-value={decision.value}
          style={{ '--trial': percent(position(range, decision.value)) }} title={exactValue(decision.value, format)}>
          {display(decision.value)}</output>}
      </div>
      {endpoint('max', 'Maximum')}
    </div>
    <div className="decision-increment">
      {showIncrement && <label>Increment <input type="number" min="0" step="any" placeholder="Continuous" value={read('step')}
        aria-label={input.title + ' increment'} aria-invalid={invalid === 'step'}
        onChange={(event) => setDraft({ ...draft, step: event.target.value })} onBlur={commitStep}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}/></label>}
      {!ready && <span>Enter an absolute range for the zero original value.</span>}
      {ready && !included && <span title={exactValue(original, format)}>Original {display(original)} is outside the range.</span>}
      {invalid && <span role="alert">{invalid === 'step' ? 'Enter a positive increment that fits the range, or leave it blank.' :
        'Enter finite endpoints with minimum below maximum and room for the increment.'}</span>}
    </div>
  </div>;
}

export function DecisionAlternatives({ analysis, decisions, change, inspect, resetToken }) {
  return <>
    <p className="note decision-coaching">Explore alternatives to reduce exposure to the most influential uncertainty.</p>
    <div className="decision-legend"><span><i className="original-square"/> Original</span>
      <span><i className="alternative-circle"/> Alternative</span></div>
    {analysis.inputs.map((input) => <DecisionSlider key={input.key + ':' + resetToken} input={input}
      original={analysis.alternatives[0].values[input.key]} decision={decisions[input.key]}
      change={(next) => change(input.key, next)} format={inspect(input.input)?.format}/>)}
  </>;
}

function ScenarioComparison({ series, domain, measure, format, direction, reference, scenarios }) {
  return <div className="scenario-comparison" role="region" aria-label="Scenario Comparison"
    data-min={domain[0]} data-max={domain[1]}>
    <div className="sensitivity-heading"><h3>Scenario Comparison</h3><p>· {measure.title}</p></div>
    <ScenarioLegend scenarios={scenarios} showTrial={false}/>
    {series.map(({ name, points }) => <div className="comparison-scenario-row" key={name}
      data-decision={name} data-outcomes={JSON.stringify(points.map(({ value }) => value))}>
      <strong>{name}</strong>
      <OutcomeScale points={points} scale={domain} format={format} label={name} direction={direction}
        reference={reference === null ? undefined : points[reference].value}
        extent={[Math.min(...points.map(({ value }) => value)), Math.max(...points.map(({ value }) => value))]}/>
    </div>)}
  </div>;
}

function Comparison({ curves, domain, regions, xFormat, format, exact, zero, measureTitle, uncertainty }) {
  const root = useRef(null);
  const [width, setWidth] = useState(480);
  useLayoutEffect(() => {
    const node = root.current;
    const resize = () => { if (node.clientWidth) setWidth(node.clientWidth); };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const points = curves[0].curve.points;
  const xRange = [points[0].x, points.at(-1).x];
  const x = (value) => 62 + (width - 86) * position(xRange, value);
  const y = (value) => 142 - 112 * position(domain, value);
  const ticks = [...new Set([domain[0], ...(zero && domain[0] < 0 && domain[1] > 0 ? [0] : []), domain[1]])];
  return <div className="decision-comparison" ref={root}>
    <div className="comparison-heading"><div><h3>Sensitivity Curve Comparison</h3><p className="sensitivity-variable">{uncertainty}</p></div>
    <div className="decision-legend"><span><i className="decision-dashed"/> {originalName}</span>
      <span><i className="decision-solid"/> {alternativeName}</span></div></div>
    <p className="note comparison-caption">Other uncertainties held at baseline values.</p>
    <svg viewBox={'0 0 ' + width + ' 174'} role="img" aria-label="Sensitivity Curve Comparison">
      <text x="62" y="12">{measureTitle}</text>
      {ticks.map((tick) => <g key={tick}><line x1="62" x2={width - 24} y1={y(tick)} y2={y(tick)}
        className={zero && tick === 0 ? 'chart-zero' : 'chart-gridline'}/>
        <text x="56" y={y(tick) + 4} textAnchor="end">{format(tick)}<title>{exact(tick)}</title></text></g>)}
      {[...new Set([xRange[0], (xRange[0] + xRange[1]) / 2, xRange[1]])].map((tick) =>
        <text key={tick} x={x(tick)} y="164" textAnchor="middle">{xFormat(tick)}</text>)}
      {[...curves].reverse().map(({ name, curve, index }) => <g key={name} data-decision={name}
        data-samples={JSON.stringify(curve.points)} strokeDasharray={index === 0 ? '6 4' : undefined}>
        {colorRuns(curve.points, regions[index]).map(({ color, points: run }, i) =>
          <polyline key={i} className="sensitivity-curve-line" stroke={color}
            points={run.map((point) => x(point.x) + ',' + y(point.y)).join(' ')}/>)}
        {zero && zeroCrossings(curve.points).map((value) => <g key={value} tabIndex="0">
          <title>{name} approximate zero crossing · {value}</title>
          <circle cx={x(value)} cy={y(0)} r={index === 0 ? 4 : 3} stroke="#425a68" fill="white"/>
          <text x={Math.max(66, Math.min(width - 72, x(value)))} y={y(0) + (index === 0 ? -9 : 17)}
            textAnchor="middle">{index === 0 ? 'Original ' : 'Alt. '}{xFormat(value)}</text>
        </g>)}
      </g>)}
      {curves[0].curve.references.map(({ i, title, x: value }) => <path key={i} tabIndex="0"
        fill={scenarioColor(i)} d={'M' + (x(value) - 4) + ' 21h8l-4 6z'}><title>{title} · {value}</title></path>)}
    </svg>
  </div>;
}

function useStableDomain(initial, candidate, includeZero = false) {
  const [extent, setExtent] = useState(() => [Math.min(...initial, ...(includeZero ? [0] : [])),
    Math.max(...initial, ...(includeZero ? [0] : []))]);
  const floor = Math.min(extent[0], ...candidate), ceiling = Math.max(extent[1], ...candidate);
  const pad = (ceiling - floor) * .08;
  const domain = [floor < extent[0] ? floor - pad : floor, ceiling > extent[1] ? ceiling + pad : ceiling];
  useLayoutEffect(() => {
    if (domain[0] !== extent[0] || domain[1] !== extent[1]) setExtent(domain);
  }, [domain[0], domain[1], extent]);
  return domain;
}

export function DeRiskingResults({ analysis, critical, decisions, inspect, open }) {
  const signature = JSON.stringify(Object.fromEntries(analysis.inputs.flatMap(({ key }) =>
    decisions[key].value !== analysis.alternatives[0].values[key] ? [[key, decisions[key].value]] : [])));
  const [ready, setReady] = useState(null);
  useEffect(() => {
    if (!open || signature === '{}' || ready?.signature === signature) return;
    const timer = setTimeout(() => {
      const overrides = JSON.parse(signature);
      const result = { signature, errors: [] };
      try { result.outcomes = evaluateAlternativeScenarios(analysis, overrides); }
      catch (error) { result.errors.push('Scenario Comparison: ' + error.message); }
      try { result.curve = sensitivitySampler(analysis, overrides).sample(critical.variable, analysis.confirmedInputs); }
      catch (error) { result.errors.push('Sensitivity Curve Comparison: ' + error.message); }
      setReady(result);
    }, 100);
    return () => clearTimeout(timer);
  }, [analysis, critical, open, signature, ready]);

  const originalOutcomes = analysis.rows.map(({ entries }) => entries[0].values[0]);
  const resolved = ready?.signature === signature ? ready : null;
  const alternative = signature === '{}' ? critical : resolved?.curve;
  const alternateOutcomes = signature === '{}' ? originalOutcomes : resolved?.outcomes;
  const measure = analysis.measures[0];
  const zero = incrementalProfit(measure.title);
  const scenarioDomain = useStableDomain(originalOutcomes, alternateOutcomes ?? []);
  const curveDomain = useStableDomain([critical.min, critical.max], alternative ? [alternative.min, alternative.max] : [], zero);
  const direction = performanceDirection(measure.title, analysis.direction);
  const reference = matchReferenceScenario(analysis.scenarios, analysis.confirmedInputs);
  const toSeries = (name, outcomes) => ({ name, points: outcomes.map((value, i) => ({ value, i, title: analysis.scenarios[i].title })) });
  const series = [toSeries(originalName, originalOutcomes),
    ...(alternateOutcomes ? [toSeries(alternativeName, alternateOutcomes)] : [])];
  const curves = [{ name: originalName, curve: critical, index: 0 },
    ...(alternative ? [{ name: alternativeName, curve: alternative, index: 1 }] : [])];
  const regions = curves.map(({ curve }) => scenarioCurveRegions(analysis, curve, direction, reference));
  const measureFormat = inspect(measure.cells[0])?.format;
  return <>
    {resolved?.errors.length > 0 ? <p role="alert">Adjust the alternative. {resolved.errors.join(' ')}</p> :
      signature !== '{}' && !resolved && <p role="status">Calculating the alternative decision…</p>}
    <ScenarioComparison series={series} domain={scenarioDomain} measure={measure} direction={direction} reference={reference}
      format={measureFormat} scenarios={analysis.scenarios}/>
    <Comparison curves={curves} domain={curveDomain} regions={regions} xFormat={formatter(inspect(critical.variable.input)?.format)}
      format={formatter(measureFormat)} exact={(value) => exactValue(value, measureFormat)} zero={zero}
      measureTitle={measure.title} uncertainty={critical.variable.title}/>
  </>;
}