import React, { useLayoutEffect, useState } from 'react';
import IconAction from './IconAction.jsx';
import { formatExcelValue } from './excel-display.js';

export function PanelHeading({ title, id, open, toggle, children }) {
  return <div className="workspace-panel-header">
    <h2><button type="button" className="panel-toggle" aria-expanded={open} aria-controls={id} onClick={toggle}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg>{title}
    </button></h2>{children}
  </div>;
}

const position = ([low, high], value) => high === low ? 50 : (value - low) / (high - low) * 100;
const bounds = (values) => [Math.min(...values), Math.max(...values)];
const percent = (x) => x + '%';

function referenceMarkers(points, scale) {
  const groups = new Map();
  for (const { title, value } of points) groups.set(value, [...(groups.get(value) ?? []), title]);
  const lanes = [];
  return [...groups].sort(([a], [b]) => a - b).map(([value, titles]) => {
    const x = position(scale, value);
    const labelX = Math.max(12, Math.min(88, x));
    let lane = lanes.findIndex((previous) => labelX - previous >= 25);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = labelX;
    return { value, titles, x, lane };
  });
}

function Scale({ points, scale, value, format, label, onChange, zero }) {
  const movable = Boolean(onChange);
  const render = (number) => formatExcelValue(number, format);
  const markers = referenceMarkers(points, scale);
  const x = value == null ? null : position(scale, value);
  const laneCount = 1 + Math.max(...markers.map(({ lane }) => lane));
  const zeroX = zero ? position(scale, 0) : null;
  return <div className="what-if-scale" data-output={!movable} style={{ '--marker-lanes': laneCount }}>
    <div className="what-if-plot">
      <div className="what-if-track" style={zero && scale[0] !== scale[1] ? {
        background: 'linear-gradient(to right, #E9B5B5 ' + percent(zeroX) + ', #9ACBBD ' + percent(zeroX) + ')',
      } : undefined}/>
      {zero && <span className="what-if-zero" style={{ left: percent(zeroX) }} title="Zero incremental profit" aria-hidden="true"/>}
      {markers.map(({ value, x, lane, titles }) => {
        const detail = titles.join(', ') + ' · ' + render(value) + ' · Excel value ' + value;
        return <React.Fragment key={value}>
          <span tabIndex={0} className="what-if-reference" data-value={value} style={{ left: percent(x) }}
            aria-label={detail} title={detail}><span className="what-if-tooltip" aria-hidden="true">{detail}</span></span>
          <span aria-hidden="true" className="what-if-reference-label"
            style={{ left: percent(x), '--marker-lane': lane, '--label-shift': x < 12 ? '0%' : x > 88 ? '-100%' : '-50%' }}>{render(value)}</span>
        </React.Fragment>;
      })}
      {movable && <input type="range" aria-label={label + ' slider'} aria-valuetext={render(value)}
        min={scale[0]} max={scale[1]} step="any" value={value} disabled={scale[0] === scale[1]}
        onChange={(event) => onChange(Number(event.target.value))}/>}
      {(!movable || scale[0] === scale[1]) && x !== null &&
        <span className="what-if-current" aria-hidden="true" style={{ left: percent(x) }}/>}
      {x !== null && <output className="what-if-value" aria-label={'Current ' + label} data-value={value}
        style={{ '--value-position': percent(x) }} title={'Excel value ' + value} aria-live="off">{render(value)}</output>}
    </div>
    {!movable && <div className="what-if-axis" data-single-value={scale[0] === scale[1]}>
      <span>{render(scale[0])}</span>
      {zero && scale[0] < 0 && scale[1] > 0 && <span style={{ left: percent(zeroX) }}>{render(0)}</span>}
      {scale[0] !== scale[1] && <span>{render(scale[1])}</span>}
    </div>}
  </div>;
}

export function WhatIfInputs({ analysis, trial, reference, change, load, reset, inspect }) {
  return <>
    <div className="what-if-controls">
      <div className="what-if-scenarios" role="group" aria-label="Starting scenario">
        {analysis.scenarios.map(({ title }, i) => <button type="button" key={i} aria-pressed={i === reference}
          onClick={() => load(i)}>{title}</button>)}
      </div>
      {Object.keys(trial).length > 0 && <span role="status" className="what-if-custom">Custom what-if</span>}
      <IconAction icon="reset" label="Reset exploration" onClick={reset} disabled={!Object.keys(trial).length}/>
    </div>
    {analysis.variables.filter(({ indicator }) => !indicator).map(({ key, title, input }) => {
      const points = analysis.scenarios.map(({ title, values }) => ({ title, value: values[key] }));
      const value = trial[key] ?? analysis.scenarios[reference].values[key];
      return <div className="what-if-line" key={key}><h3>{title}</h3>
        <Scale points={points} scale={bounds(points.map((point) => point.value))} value={value}
          format={inspect(input)?.format} label={title} onChange={(next) => change(key, next)}/>
      </div>;
    })}
  </>;
}

function Outcome({ measure, points, value, format, primary }) {
  const zero = /\b(?:incremental profit|profit change|change in profit)\b/i.test(measure.title);
  const [low, high] = bounds([...points.map((point) => point.value), ...(zero ? [0] : [])]);
  const [extent, setExtent] = useState([low, high]);
  const minimum = Math.min(low, extent[0]), maximum = Math.max(high, extent[1]);
  const padding = Math.max((maximum - minimum) * .12, Math.abs(value ?? 0) * .002);
  const scale = [value != null && value < minimum ? value - padding : minimum,
    value != null && value > maximum ? value + padding : maximum];
  useLayoutEffect(() => {
    if (scale[0] !== extent[0] || scale[1] !== extent[1]) setExtent(scale);
  }, [scale[0], scale[1], extent]);
  return <div className="what-if-line" data-primary={primary}><h3>{measure.title}</h3>
    <Scale points={points} scale={scale} value={value} format={format} label={measure.title} zero={zero}/>
  </div>;
}

export function WhatIfResults({ analysis, live, inspect }) {
  return analysis.measures.map((measure, i) => <Outcome key={i} measure={measure} primary={i === 0}
    format={inspect(measure.cells[0])?.format} value={live?.values[i]}
    points={analysis.rows.map(({ scenario, entries }) => ({ title: scenario.title, value: entries[0].values[i] }))}/>);
}
