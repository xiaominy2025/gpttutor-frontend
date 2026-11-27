import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { compactValue, exactValue, matchReferenceScenario, performanceDirection,
  scenarioCurveColor, scenarioCurveRegions, zeroCrossings } from './analytical-display.js';
import { incrementalProfit, sensitivitySampler } from './current-sensitivity.js';
import { OutcomeScale, ScenarioLegend, scenarioColor } from './WhatIfWorkspace.jsx';
import { comparisonAxis, decisionIncrement, decisionTicks, decisionValue, dialFraction, evaluateAlternativeScenarios, updateDecisionRange } from './de-risking.js';

const originalName = 'Original Decision';
const alternativeName = 'Alternative Decision';
const position = ([low, high], value) => high === low ? .5 : (value - low) / (high - low);

const formatter = (format) => (value) => compactValue(value, format);
const dialWidth = 280;
const dialTop = 6;
const dialHeight = 156;
const dialCenter = 128;
const dialRadius = 72;
const dialPoint = (fraction, radius) => {
  const angle = Math.PI * (1 - fraction);
  return [dialWidth / 2 + radius * Math.cos(angle), dialCenter - radius * Math.sin(angle)];
};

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

export function DecisionDial({ input, original, decision, change, format, showLegend, indicatorTooltips = false }) {
  const [draft, setDraft] = useState({});
  const [invalid, setInvalid] = useState(null);
  const [touchTip, setTouchTip] = useState(null);
  useEffect(() => {
    if (!touchTip) return;
    const close = event => { if (!event.target.closest?.('[data-dial-indicator]')) setTouchTip(null); };
    document.addEventListener('pointerdown',close);
    return () => document.removeEventListener('pointerdown',close);
  }, [touchTip]);
  const display = (value) => compactValue(value, format, Number.isInteger(decision.step) && Number.isInteger(original) ? 'integer' : 'continuous');
  const range = [decision.min, decision.max];
  const ready = range.every(Number.isFinite);
  const included = ready && original >= range[0] && original <= range[1];
  const pointer = useRef(null);
  const originalDescription = useId();
  const originalPoint = ready ? dialPoint(Math.max(0, Math.min(1, position(range, original))), dialRadius) : null;
  const squareY = originalPoint?.[1];
  const fraction = ready ? position(range, decision.value) : null;
  const nominalTail = ready && dialPoint(fraction, dialRadius + 8);
  const nearEndpoint = ready && nominalTail[1] > 109;
  const nearOriginalLabel = originalPoint && Math.abs(nominalTail[0] - originalPoint[0]) < 29 &&
    Math.abs(nominalTail[1] - (squareY - 13)) < 15;
  const marker = ready && dialPoint(fraction, dialRadius - 8);
  const different = decision.value !== original;
  const ticks = decisionTicks(decision, original);
  let labelRadius = nearEndpoint ? 126 : nearOriginalLabel ? 120 : 95;
  let labelPoint = ready && dialPoint(fraction, labelRadius);
  const originalText = display(original);
  const alternativeText = display(decision.value);
  const alternativeTooltip = 'Alternative decision: ' + exactValue(decision.value, format);
  const originalTooltip = 'Original decision: ' + exactValue(original, format) + (included ? '' : ' (outside range)');
  function inspectIndicator(event) {
    if (event.pointerType !== 'touch') return;
    event.stopPropagation();
    event.preventDefault();
    const text = event.currentTarget.getAttribute('data-tooltip');
    setTouchTip(prior => prior===text ? null : text);
  }
  // Move along the same radius until the two text boxes have clearance.
  while (originalPoint && labelRadius < 126 &&
    Math.abs(labelPoint[0] - originalPoint[0]) < 43 && Math.abs(labelPoint[1] - (squareY - 13)) < 18) {
    labelPoint = dialPoint(fraction, ++labelRadius);
  }
  const increment = ready ? decisionIncrement(decision) : null;
  const update = (value) => change({ ...decision, value: decisionValue(decision, value, original) });
  function adjustPointer(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) * dialWidth / box.width - dialWidth / 2;
    const y = (event.clientY - box.top) * dialHeight / box.height + dialTop - dialCenter;
    if (Math.hypot(x, y) < 10) return;
    update(range[0] + dialFraction(x, y) * (range[1] - range[0]));
  }
  function adjustKey(event) {
    const offsets = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };
    if (!ready || (!(event.key in offsets) && !['Home', 'End'].includes(event.key))) return;
    event.preventDefault();
    update(event.key === 'Home' ? range[0] : event.key === 'End' ? range[1] :
      decision.value + offsets[event.key] * increment);
  }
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
  const endpoint = (key, label) => <input type="number" step="any" value={read(key)} aria-label={input.title + ' ' + label}
    className={key === 'min' ? 'dial-min' : 'dial-max'} aria-invalid={invalid === key} placeholder='—' onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
    onBlur={() => commitEndpoint(key)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>;
  return <div className="decision-dial-row">
    <div className="decision-dial-heading"><strong>{input.title}</strong>
      {showLegend && <div className="decision-legend"><span><i className="original-square"/> Original</span>
        <span><i className="alternative-circle"/> Alternative</span></div>}
    </div>
    <div className="decision-dial">
      <svg viewBox={`0 ${dialTop} ${dialWidth} ${dialHeight}`} role="slider" tabIndex={ready ? 0 : -1}
        aria-label={input.title + ' alternative dial'} aria-disabled={!ready} aria-describedby={originalDescription}
        aria-valuemin={decision.min ?? undefined} aria-valuemax={decision.max ?? undefined}
        aria-valuenow={ready ? decision.value : undefined} aria-valuetext={indicatorTooltips ? alternativeTooltip : exactValue(decision.value, format)}
        data-tooltip={ready ? indicatorTooltips ? alternativeTooltip : exactValue(decision.value, format) : undefined}
        onKeyDown={event => {
          if (indicatorTooltips) delete event.currentTarget.dataset.pointerFocus;
          adjustKey(event);
        }} onBlur={indicatorTooltips ? event => {
          if (!event.currentTarget.contains(event.relatedTarget)) delete event.currentTarget.dataset.pointerFocus;
        } : undefined}
        onPointerDown={(event) => {
          if (!ready || event.button !== 0 || pointer.current !== null) return;
          pointer.current = event.pointerId;
          if (indicatorTooltips) event.currentTarget.dataset.pointerFocus = 'true';
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          adjustPointer(event);
        }} onPointerMove={(event) => {
          if (pointer.current === event.pointerId) adjustPointer(event);
        }} onLostPointerCapture={() => { pointer.current = null; }}>
        <desc id={originalDescription}>Original value {exactValue(original, format)}{ready && !included ? ', outside the dial range' : ''}</desc>
        <path d="M68 128a72 72 0 0 1 144 0" className="decision-dial-arc"/>
        <g className="decision-dial-ticks" aria-hidden="true">
          {ticks.map((value) => {
            const at = position(range, value);
            const [x1, y1] = dialPoint(at, dialRadius), [x2, y2] = dialPoint(at, dialRadius + 5);
            return <line key={value} data-value={value} x1={x1} y1={y1} x2={x2} y2={y2}/>;
          })}
        </g>
        <g className="decision-dial-pointer" aria-hidden="true">
          {marker && <line x1={dialWidth / 2} y1={dialCenter} x2={marker[0]} y2={marker[1]}/>}
          <circle className="decision-dial-pivot" cx={dialWidth / 2} cy={dialCenter} r="3"/>
        </g>
        {originalPoint && <>
          <rect {...(indicatorTooltips ? {tabIndex:0, role:'img', 'aria-label':originalTooltip, 'data-dial-indicator':true, onPointerDown:inspectIndicator} : {})} className="decision-original-marker" x={originalPoint[0] - 4} y={squareY - 4} width="8" height="8"
            data-tooltip={indicatorTooltips ? originalTooltip : 'Original � ' + exactValue(original, format) + (included ? '' : ' (outside range)')}/>
          <text className="decision-dial-original-value" x={originalPoint[0]} y={squareY - 13}
            fontSize={Math.min(13, 70 / originalText.length)} data-tooltip={indicatorTooltips ? originalTooltip : undefined}>{originalText}</text>
        </>}
        {marker && different && <circle className="decision-dial-pointer decision-dial-marker"
          {...(indicatorTooltips ? {tabIndex:0, role:'img', 'aria-label':alternativeTooltip, 'data-tooltip':alternativeTooltip, 'data-dial-indicator':true, onPointerDown:inspectIndicator} : {'aria-hidden':true})}
          cx={marker[0]} cy={marker[1]} r="3"/>}
        {labelPoint && different && <text className="decision-dial-alternative-value" x={labelPoint[0]} y={labelPoint[1]}
          fontSize={Math.min(16, 56 / alternativeText.length)} data-value={decision.value} data-tooltip={indicatorTooltips ? alternativeTooltip : undefined}>
          {alternativeText}
        </text>}
      </svg>
      {touchTip && <span className="workspace-tooltip simulation-dial-touch-tooltip" role="status">{touchTip}</span>}
      {endpoint('min', 'Minimum')}
      {endpoint('max', 'Maximum')}
    </div>
    <div className="decision-dial-buttons">
      <button type="button" aria-label={'Decrease ' + input.title} disabled={!ready || decisionValue(decision, range[0], original) === decision.value}
        onClick={() => update(decision.value - increment)}>−</button>
      <button type="button" aria-label={'Increase ' + input.title} disabled={!ready || decisionValue(decision, range[1], original) === decision.value}
        onClick={() => update(decision.value + increment)}>+</button>
    </div>
    {(!ready || !included || invalid) && <div className="decision-range-note">
      {!ready && <span>Enter an absolute range for the zero original value.</span>}
      {ready && !included && <span>Original value is outside the range.</span>}
      {invalid && <span role="alert">Enter finite endpoints with minimum below maximum and room for the increment.</span>}
    </div>}
  </div>;
}

export function DecisionAlternatives({ analysis, decisions, change, inspect, resetToken }) {
  return <div className="decision-dial-grid">{analysis.inputs.map((input, index) => <DecisionDial key={input.key + ':' + resetToken} input={input}
      showLegend={index === 0}
      original={analysis.alternatives[0].values[input.key]} decision={decisions[input.key]}
      change={(next) => change(input.key, next)} format={inspect(input.input)?.format}/>)}</div>;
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

function Comparison({ curves, regions, xFormat, format, exact, zero, measureTitle, uncertainty, matching }) {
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
  const { domain, ticks } = comparisonAxis(Math.min(...curves.map(({ curve }) => curve.min)),
    Math.max(...curves.map(({ curve }) => curve.max)));
  const y = (value) => 142 - 112 * position(domain, value);

  return <div className="decision-comparison" ref={root}>
    <div className="comparison-heading"><div><div className="comparison-method">
      <h3 tabIndex={0} aria-describedby="comparison-methodology">Sensitivity Curve Comparison</h3>
      <span id="comparison-methodology" className="analytical-tooltip" role="tooltip">Other uncertainties held at baseline values.</span>
    </div><p className="sensitivity-variable">{uncertainty}</p></div>
    <div className="decision-legend"><span><i className="decision-dashed"/> {originalName}</span>
      <span><i className="decision-solid"/> {alternativeName}</span></div></div>
    {matching && <p className="note">Original and Alternative Decisions coincide.</p>}
    <svg viewBox={'0 0 ' + width + ' 174'} role="img" aria-label="Sensitivity Curve Comparison"
      data-y-min={domain[0]} data-y-max={domain[1]}>
      <text x="62" y="12">{measureTitle}</text>
      {ticks.map((tick) => <g key={tick}><line x1="62" x2={width - 24} y1={y(tick)} y2={y(tick)}
        className={zero && tick === 0 ? 'chart-zero' : 'chart-gridline'}/>
        <text x="56" y={y(tick) + 4} textAnchor="end" data-tooltip={exact(tick)}>{tick === 0 ? exact(0).split(' (Excel value')[0] : format(tick)}</text></g>)}
      {[...new Set([xRange[0], (xRange[0] + xRange[1]) / 2, xRange[1]])].map((tick) =>
        <text key={tick} x={x(tick)} y="164" textAnchor="middle">{xFormat(tick)}</text>)}
      {[...curves].reverse().map(({ name, curve, index }) => <g key={name} data-decision={name}
        data-samples={JSON.stringify(curve.points)} strokeDasharray={index === 0 ? '6 4' : undefined}>
        {colorRuns(curve.points, regions[index]).map(({ color, points: run }, i) => {
          const line = run.map((point) => x(point.x) + ',' + y(point.y)).join(' ');
          return <g key={i}>
            {index === 0 && curves.length > 1 && <polyline points={line} fill="none" stroke="white" strokeWidth="4" aria-hidden="true"/>}
            <polyline className="sensitivity-curve-line" stroke={color} points={line}/>
          </g>;
        })}
        {zero && zeroCrossings(curve.points).map((value) => <g key={value} tabIndex="0"
          aria-label={(matching ? 'Both decisions' : name) + ' approximate zero crossing � ' + value}
          data-tooltip={(matching ? 'Both decisions' : name) + ' approximate zero crossing � ' + value}>
          <circle cx={x(value)} cy={y(0)} r={index === 0 ? 4 : 3} stroke="#425a68" fill="white"/>
          <text x={Math.max(66, Math.min(width - 72, x(value)))} y={y(0) + (index === 0 ? -9 : 17)}
            textAnchor="middle">{matching ? '' : index === 0 ? 'Original ' : 'Alt. '}{xFormat(value)}</text>
        </g>)}
      </g>)}
      {curves[0].curve.references.map(({ i, title, x: value }) => <path key={i} tabIndex="0"
        fill={scenarioColor(i)} d={'M' + (x(value) - 4) + ' 21h8l-4 6z'} aria-label={title + ': ' + value} data-tooltip={title + ': ' + value}/>)}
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

export function DeRiskingResults({ analysis, critical, decisions, inspect, open, reportResult }) {
  const signature = JSON.stringify(Object.fromEntries(analysis.inputs.flatMap(({ key }) =>
    decisions[key].value !== analysis.alternatives[0].values[key] ? [[key, decisions[key].value]] : [])));
  const [ready, setReady] = useState(null);
  useEffect(() => {
    if (reportResult || !open || signature === '{}' || ready?.signature === signature) return;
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
  }, [analysis, critical, open, signature, ready, reportResult]);

  const originalOutcomes = analysis.rows.map(({ entries }) => entries[0].values[0]);
  const resolved = reportResult ?? (ready?.signature === signature ? ready : null);
  const alternative = signature === '{}' ? critical : resolved?.curve;
  const alternateOutcomes = signature === '{}' ? originalOutcomes : resolved?.outcomes;
  const measure = analysis.measures[0];
  const zero = incrementalProfit(measure.title);
  const scenarioDomain = useStableDomain(originalOutcomes, alternateOutcomes ?? []);
  const direction = performanceDirection(measure.title, analysis.direction);
  const reference = matchReferenceScenario(analysis.scenarios, analysis.confirmedInputs);
  const toSeries = (name, outcomes) => ({ name, points: outcomes.map((value, i) => ({ value, i, title: analysis.scenarios[i].title })) });
  const series = [toSeries(originalName, originalOutcomes),
    ...(alternateOutcomes ? [toSeries(alternativeName, alternateOutcomes)] : [])];
  const curves = [{ name: originalName, curve: critical, index: 0 },
    ...(alternative && signature !== '{}' ? [{ name: alternativeName, curve: alternative, index: 1 }] : [])];
  const regions = curves.map(({ curve }) => scenarioCurveRegions(analysis, curve, direction, reference));
  const measureFormat = inspect(measure.cells[0])?.format;
  return <>
    {resolved?.errors.length > 0 ? <p role="alert">Adjust the alternative. {resolved.errors.join(' ')}</p> :
      signature !== '{}' && !resolved && <p role="status">Calculating the alternative decision…</p>}
    <ScenarioComparison series={series} domain={scenarioDomain} measure={measure} direction={direction} reference={reference}
      format={measureFormat} scenarios={analysis.scenarios}/>
    <Comparison curves={curves} regions={regions} xFormat={formatter(inspect(critical.variable.input)?.format)}
      format={formatter(measureFormat)} exact={(value) => exactValue(value, measureFormat)} zero={zero}
      measureTitle={measure.title} uncertainty={critical.variable.title} matching={signature === '{}'}/>
  </>;
}
