import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { compactValue, exactValue, matchReferenceScenario, performanceColor, performanceDirection,
  scenarioCurveColor, scenarioCurveRegions, zeroCrossings } from './analytical-display.js';
import { incrementalProfit, sensitivitySampler } from './current-sensitivity.js';
import { scenarioColor } from './WhatIfWorkspace.jsx';
import { decisionValue, tradeoffs, updateDecisionRange } from './de-risking.js';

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
    <strong>{input.title}</strong>
    <div className="decision-unified">
      {endpoint('min', 'Minimum')}
      <div className="decision-track" data-ready={ready}>
        {included && <span className="decision-original" style={{ left: percent(position(range, original)) }}
          title={exactValue(original, format)}>{compactValue(original, format)}<i aria-hidden="true"/></span>}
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
          {compactValue(decision.value, format)}</output>}
      </div>
      {endpoint('max', 'Maximum')}
    </div>
    <div className="decision-increment">
      <label>Increment <input type="number" min="0" step="any" placeholder="Continuous" value={read('step')}
        aria-label={input.title + ' increment'} aria-invalid={invalid === 'step'}
        onChange={(event) => setDraft({ ...draft, step: event.target.value })} onBlur={commitStep}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}/></label>
      {!ready && <span>Enter an absolute range for the zero original value.</span>}
      {ready && !included && <span title={exactValue(original, format)}>Original {compactValue(original, format)} is outside the range.</span>}
      {invalid && <span role="alert">{invalid === 'step' ? 'Enter a positive increment that fits the range, or leave it blank.' :
        'Enter finite endpoints with minimum below maximum and room for the increment.'}</span>}
    </div>
  </div>;
}

export function DecisionAlternatives({ analysis, critical, decisions, change, inspect, resetToken }) {
  return <>
    <p className="note decision-coaching">Focus on the most influential uncertainty and explore alternative decisions to reduce economic exposure.</p>
    <p className="critical-uncertainty"><strong>Critical uncertainty</strong> · {critical.variable.title}</p>
    <div className="decision-legend"><span><i className="original-square"/> {originalName}</span>
      <span><i className="alternative-circle"/> {alternativeName}</span></div>
    {analysis.inputs.map((input) => <DecisionSlider key={input.key + ':' + resetToken} input={input}
      original={analysis.alternatives[0].values[input.key]} decision={decisions[input.key]}
      change={(next) => change(input.key, next)} format={inspect(input.input)?.format}/>)}
  </>;
}

function Exposure({ curves, domain, format, exact, regions, direction, reference }) {
  return <div className="economic-exposure" role="region" aria-label="Economic Exposure"
    data-min={domain[0]} data-max={domain[1]}>
    <h3>Economic Exposure</h3>
    <p className="note">Scenario markers vary only the critical uncertainty. Other uncertainties stay at confirmed values.</p>
    {curves.map(({ name, curve, index }) => {
      const groups = new Map();
      for (const marker of curve.references) groups.set(marker.y, [...(groups.get(marker.y) ?? []), marker]);
      const referenceY = reference === null ? null : curve.references[reference]?.y;
      const split = Number.isFinite(referenceY) ? Math.max(curve.min, Math.min(curve.max, referenceY)) : curve.max;
      const shade = (value) => performanceColor(value, referenceY, regions[index] ? direction : null,
        '#E9B5B5', '#9ACBBD', '#AAB8B7');
      return <div className="exposure-row" key={name} data-min={curve.min} data-max={curve.max}>
        <strong>{name}</strong>
        <div className="exposure-plot" style={{ '--marker-count': groups.size }}>
          <div className="exposure-track">
            {[[curve.min, split], [split, curve.max]].filter(([a, b]) => b > a).map(([a, b]) =>
              <i key={a} style={{ left: percent(position(domain, a)), width: percent(position(domain, b) - position(domain, a)),
                background: shade((a + b) / 2) }}/>)}
            {curve.min === curve.max && <i className="exposure-flat" style={{ left: percent(position(domain, curve.min)) }}/>}
          </div>
          {[...groups].map(([y, items], k) => {
            const markerX = percent(position(domain, y));
            const detail = items.map(({ title }) => title).join(', ') + ' · ' + exact(y);
            return <React.Fragment key={y}>
              <span className="exposure-triangles" aria-hidden="true" style={{ left: markerX }}>
                {items.map(({ i }) => <i key={i} style={{ background: scenarioColor(i) }}/>)}
              </span>
              <span className="exposure-marker" tabIndex={0} style={{ '--marker-x': markerX, '--marker-y': k * 13 }}
                title={detail} aria-label={detail}>{format(y)}</span>
            </React.Fragment>;
          })}
          <span className="exposure-endpoint" title={exact(curve.min)}
            style={{ '--end': percent(position(domain, curve.min)) }}>{format(curve.min)}</span>
          <span className="exposure-endpoint exposure-maximum" title={exact(curve.max)}
            style={{ '--end': percent(position(domain, curve.max)) }}>{format(curve.max)}</span>
        </div>
      </div>;
    })}
  </div>;
}

function Comparison({ curves, domain, regions, xFormat, format, exact, zero, measureTitle }) {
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
    <h3>Sensitivity Curve Comparison</h3>
    <div className="decision-legend"><span><i className="decision-dashed"/> {originalName}</span>
      <span><i className="decision-solid"/> {alternativeName}</span></div>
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

export function DeRiskingResults({ analysis, critical, decisions, inspect, open }) {
  const signature = JSON.stringify(Object.fromEntries(analysis.inputs.flatMap(({ key }) =>
    decisions[key].value !== analysis.alternatives[0].values[key] ? [[key, decisions[key].value]] : [])));
  const [ready, setReady] = useState(null);
  const [extent, setExtent] = useState([critical.min, critical.max]);
  useEffect(() => {
    if (!open || signature === '{}' || ready?.signature === signature) return;
    const timer = setTimeout(() => {
      try {
        const curve = sensitivitySampler(analysis, JSON.parse(signature)).sample(critical.variable, analysis.confirmedInputs);
        setReady({ signature, curve });
      } catch (error) { setReady({ signature, error: error.message }); }
    }, 100);
    return () => clearTimeout(timer);
  }, [analysis, critical, open, signature, ready]);
  const alternative = signature === '{}' ? critical : ready?.signature === signature ? ready.curve : null;
  const measure = analysis.measures[0];
  const zero = incrementalProfit(measure.title);
  const floor = Math.min(extent[0], alternative?.min ?? Infinity, zero ? 0 : Infinity);
  const ceiling = Math.max(extent[1], alternative?.max ?? -Infinity, zero ? 0 : -Infinity);
  const pad = (ceiling - floor) * .08;
  const domain = [floor < extent[0] ? floor - pad : floor, ceiling > extent[1] ? ceiling + pad : ceiling];
  useLayoutEffect(() => {
    if (domain[0] !== extent[0] || domain[1] !== extent[1]) setExtent(domain);
  }, [domain[0], domain[1], extent]);
  const direction = performanceDirection(measure.title, analysis.direction);
  const reference = matchReferenceScenario(analysis.scenarios, analysis.confirmedInputs);
  const curves = [{ name: originalName, curve: critical, index: 0 },
    ...(alternative ? [{ name: alternativeName, curve: alternative, index: 1 }] : [])];
  const regions = curves.map(({ curve }) => scenarioCurveRegions(analysis, curve, direction, reference));
  const format = formatter(inspect(measure.cells[0])?.format);
  const exact = (value) => exactValue(value, inspect(measure.cells[0])?.format);
  const changes = alternative ? tradeoffs(critical, alternative, direction) : null;
  const failure = ready?.signature === signature && ready.error;
  return <>
    <p className="critical-uncertainty"><strong>Critical uncertainty</strong> · {critical.variable.title}</p>
    {failure ? <p role="alert">Adjust the alternative. {failure}</p> : !alternative &&
      <p role="status">Calculating the alternative decision…</p>}
    <Exposure curves={curves} domain={domain} format={format} exact={exact} regions={regions} direction={direction} reference={reference}/>
    <Comparison curves={curves} domain={domain} regions={regions} xFormat={formatter(inspect(critical.variable.input)?.format)}
      format={format} exact={exact} zero={zero} measureTitle={measure.title}/>
    {changes && <dl className="decision-tradeoffs" aria-label="Economic trade-offs">
      <div><dt>{direction ? 'Downside outcome change' : 'Minimum outcome change'}</dt><dd title={exact(changes.first)}>{format(changes.first)}</dd></div>
      <div><dt>{direction ? 'Upside outcome change' : 'Maximum outcome change'}</dt><dd title={exact(changes.second)}>{format(changes.second)}</dd></div>
      <div><dt>Economic exposure change{changes.exposureIsPercent ? '' : ' (absolute)'}</dt>
        <dd title={changes.exposureIsPercent ? exactValue(changes.exposure, '0%') : exact(changes.exposure)}>
          {changes.exposureIsPercent ? compactValue(changes.exposure, '0%') : format(changes.exposure)}</dd></div>
    </dl>}
    <p className="note">Is the change in economic exposure worth the trade-off in potential returns?</p>
  </>;
}
