import React, { useEffect, useMemo, useState } from 'react';
import { formatExcelValue } from './excel-display.js';
import { incrementalProfit, sensitivitySampler } from './current-sensitivity.js';
import { formatTrial, scenarioColor } from './WhatIfWorkspace.jsx';

const fraction = (value, low, high) => high === low ? .5 : (value - low) / (high - low);
const pct = (ratio) => ratio * 100 + '%';
const signed = (value, format) => (value > 0 ? '+' : '') + format(value);

function Tornado({ curves, current, active, choose, format }) {
  const minimum = Math.min(0, ...curves.map(({ min }) => min - current));
  const maximum = Math.max(0, ...curves.map(({ max }) => max - current));
  const position = (value) => fraction(value, minimum, maximum);
  const zero = position(0);
  return <div className="tornado" role="region" aria-label="Tornado chart" data-baseline={current} style={{ '--baseline-x': pct(zero) }}>
    <h3>Economic impact by variable</h3>
    {curves.map(({ variable, min, max, spread }) => {
      const start = min - current, end = max - current;
      return <button type="button" className="tornado-row" key={variable.key} aria-pressed={active === variable.key}
        data-variable={variable.key} data-min={min} data-max={max} data-spread={spread} onClick={() => choose(variable.key)}>
        <span className="tornado-label">{variable.title}</span>
        <span className="tornado-values"><span>{signed(start, format)}</span><span>{signed(end, format)}</span></span>
        <span className="tornado-track" aria-hidden="true">
          {[[start, Math.min(0, end), 'down'], [Math.max(0, start), end, 'up']].filter(([a, b]) => b > a).map(([a, b, direction]) =>
            <i key={direction} data-direction={direction} style={{ left: pct(position(a)), width: pct(position(b) - position(a)) }}/>)}
          {start === end && <i className="tornado-flat" style={{ left: pct(position(start)) }}/>}
        </span>
      </button>;
    })}
    <div className="tornado-axis">
      <span>{signed(minimum, format)}</span><span>{signed(maximum, format)}</span>
      <strong className="tornado-baseline">0 · Current trial</strong>
    </div>
  </div>;
}

function DetailCurve({ curve, input, current, inputFormat, format, zero, measureTitle }) {
  const { variable, points, references, min, max } = curve;
  const [left, right] = [Math.min(points[0].x, input), Math.max(points.at(-1).x, input)];
  const bottom = Math.min(min, current, ...(zero ? [0] : []));
  const top = Math.max(max, current, ...(zero ? [0] : []));
  const x = (value) => 105 + 350 * fraction(value, left, right);
  const y = (value) => 139 - 114 * fraction(value, bottom, top);
  const xTicks = [...new Set([left, left + (right - left) / 2, right])];
  const yTicks = [...new Set([bottom, top, ...(zero ? (bottom < 0 && top > 0 ? [0] : []) : [bottom + (top - bottom) / 2])])];
  const crossings = zero ? points.slice(1).flatMap((point, i) => {
    const prior = points[i];
    if (prior.y * point.y < 0) return [prior.x + (point.x - prior.x) * -prior.y / (point.y - prior.y)];
    if (point.y === 0 && prior.y !== 0 && points[i + 2]?.y !== 0) return [point.x];
    return [];
  }) : [];
  return <div className="sensitivity-detail" data-selected={variable.title}>
    <h3>{variable.title}</h3>
    <svg viewBox="0 0 480 175" role="img" aria-label={'Sensitivity curve for ' + variable.title}>
      <title>One-variable evaluations at current trial assumptions</title>
      <text x="105" y="13">{measureTitle}</text>
      {yTicks.map((tick) => <g key={tick}><line className="chart-gridline" x1="105" x2="455" y1={y(tick)} y2={y(tick)}/>
        <text x="99" textAnchor="end" y={y(tick) + 5}>{format(tick)}</text></g>)}
      {zero && <line className="chart-zero" x1="105" x2="455" y1={y(0)} y2={y(0)}><title>Zero incremental profit</title></line>}
      {xTicks.map((tick) => <text key={tick} x={x(tick)} y="160" textAnchor="middle">{inputFormat(tick)}</text>)}
      {points.length === 1 ? <circle cx={x(points[0].x)} cy={y(points[0].y)} r="3" fill="#087B70"/> :
        <polyline className="sensitivity-curve-line" points={points.map((point) => x(point.x) + ',' + y(point.y)).join(' ')}/>}
      {references.map(({ title, i, x: value, y: outcome }) => {
        const sx = x(value), sy = y(outcome);
        return <path key={i} tabIndex="0" fill={scenarioColor(i)} d={`M${sx - 5} ${sy - 9}h10l-5 7z`}
          aria-label={title + ' one-variable point: ' + inputFormat(value) + ', ' + format(outcome)}>
          <title>{title} scenario input at current other assumptions · {inputFormat(value)} · {format(outcome)}</title>
        </path>;
      })}
      <circle className="sensitivity-current" cx={x(input)} cy={y(current)} r="5" data-value={current}>
        <title>Current trial · {inputFormat(input)} · {format(current)}</title>
      </circle>
    </svg>
    <p className="sensitivity-current-label">{inputFormat(input)} <span aria-hidden="true">→</span> <strong>{format(current)}</strong></p>
    {zero && <p className="sensitivity-boundary">{crossings.length ? 'Approximate zero crossings: ' + crossings.map(inputFormat).join(', ') : 'Dashed line: zero incremental profit.'}</p>}
  </div>;
}

export default function SensitivityPanel({ analysis, baseline, live, selected, choose, inspect, open }) {
  const sampler = useMemo(() => sensitivitySampler(analysis), [analysis]);
  const [ranked, setRanked] = useState(null);
  useEffect(() => {
    if (!live || !open) return;
    const timer = setTimeout(() => {
      try { setRanked({ baseline, curves: sampler.rank(baseline) }); }
      catch (error) { setRanked({ baseline, error: error.message }); }
    }, 140);
    return () => clearTimeout(timer);
  }, [baseline, live, open, sampler]);

  if (!live || !open) return null;
  if (!sampler.variables.length) return <p>No controllable uncertainty variables are mapped.</p>;
  const fresh = ranked?.baseline === baseline ? ranked : null;
  const variable = sampler.variables.find(({ key }) => key === selected) ?? fresh?.curves?.[0]?.variable;
  const measure = analysis.measures[0];
  const format = (value) => formatExcelValue(value, inspect(measure.cells[0])?.format);
  let curve, error;
  if (variable) {
    try { curve = sampler.sample(variable, baseline); }
    catch (failure) { error = failure.message; }
  }
  return <>
    <p className="note sensitivity-caption">Other variables held at their current trial values.</p>
    {fresh?.curves ? <Tornado curves={fresh.curves} current={live.values[0]} active={variable?.key} choose={choose} format={format}/> :
      <p role={fresh?.error ? 'alert' : 'status'} className="tornado-pending">{fresh?.error || 'Updating sampled economic impacts…'}</p>}
    {curve && <DetailCurve curve={curve} input={baseline[variable.key]} current={live.values[0]} format={format}
      inputFormat={(value) => formatTrial(value, inspect(variable.input)?.format)} zero={incrementalProfit(measure.title)}
      measureTitle={measure.title}/>}
    {error && <p role="alert">{error}</p>}
  </>;
}
