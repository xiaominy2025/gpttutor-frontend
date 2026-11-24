import React, { useLayoutEffect, useState } from 'react';
import IconAction from './IconAction.jsx';
import { formatExcelValue } from './excel-display.js';
import { incrementalProfit, scenarioRange } from './current-sensitivity.js';

const scenarioColors = ['#537D90', '#C77968', '#78A68A', '#786C99', '#A47D3B', '#568D91',
  '#9B6481', '#657787', '#8A7967', '#6B8151'];
export const scenarioColor = (index) => scenarioColors[index] ?? 'hsl(' + (index * 137.508 % 360) + ' 26% 42%)';
export const formatTrial = (value, format = '') => format.includes('%')
  ? new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 4 }).format(value)
  : formatExcelValue(value, format);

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
  for (const point of points) groups.set(point.value, [...(groups.get(point.value) ?? []), point]);
  const lanes = [];
  return [...groups].sort(([a], [b]) => a - b).map(([value, scenarios]) => {
    const x = position(scale, value);
    const labelX = Math.max(12, Math.min(88, x));
    let lane = lanes.findIndex((previous) => labelX - previous >= 25);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = labelX;
    return { value, scenarios, x, lane };
  });
}

function Scale({ points, scale, value, format, label, onChange, zero }) {
  const movable = Boolean(onChange);
  const render = (number) => formatExcelValue(number, format);
  const renderValue = movable ? (number) => formatTrial(number, format) : render;
  const markers = referenceMarkers(points, scale);
  const x = value == null ? null : position(scale, value);
  const laneCount = 1 + Math.max(...markers.map(({ lane }) => lane));
  const zeroX = zero ? position(scale, 0) : null;
  return <div className="what-if-scale" data-output={!movable} style={{ '--marker-lanes': laneCount }}>
    <div className="what-if-plot">
      <div className="what-if-track" style={zero && scale[0] !== scale[1] ? {
        background: 'linear-gradient(to right, #E9B5B5 ' + percent(zeroX) + ', #9ACBBD ' + percent(zeroX) + ')',
      } : undefined}/>
      {zero && <span className="what-if-zero" style={{ left: percent(zeroX) }} title="Zero incremental profit"><span>{render(0)}</span></span>}
      {markers.map(({ value, x, lane, scenarios }) => {
        const detail = scenarios.map(({ title }) => title).join(', ') + ' · ' + renderValue(value) + ' · Excel value ' + value;
        return <React.Fragment key={value}>
          <span tabIndex={0} className="what-if-reference" data-value={value} style={{ left: percent(x) }}
            aria-label={detail} title={detail}><span aria-hidden="true" className="what-if-triangles">
              {scenarios.map(({ i }) => <i key={i} data-scenario={i} style={{ '--scenario-color': scenarioColor(i) }}/>)}
            </span><span className="what-if-tooltip" aria-hidden="true">{detail}</span></span>
          <span aria-hidden="true" className="what-if-reference-label"
            style={{ left: percent(x), '--marker-lane': lane, '--label-shift': x < 12 ? '0%' : x > 88 ? '-100%' : '-50%' }}>{renderValue(value)}</span>
        </React.Fragment>;
      })}
      {movable && <input type="range" aria-label={label + ' slider'} aria-valuetext={renderValue(value)}
        min={scale[0]} max={scale[1]} step="any" value={value} disabled={scale[0] === scale[1]}
        onChange={(event) => onChange(Number(event.target.value))}/>}
      {(!movable || scale[0] === scale[1]) && x !== null &&
        <span className="what-if-current" aria-hidden="true" style={{ left: percent(x) }}/>}
      {x !== null && <output className="what-if-value" aria-label={'Current ' + label} data-value={value}
        style={{ '--value-position': percent(x) }} title={'Excel value ' + value} aria-live="off">{renderValue(value)}</output>}
    </div>
  </div>;
}

export function WhatIfInputs({ analysis, trial, baseline, change, reset, inspect }) {
  return <>
    <div className="what-if-controls">
      <ul className="scenario-legend" aria-label="Scenario colors">
        {analysis.scenarios.map(({ title }, i) => <li key={i}><i style={{ '--scenario-color': scenarioColor(i) }} aria-hidden="true"/>{title}</li>)}
      </ul>
      <IconAction icon="reset" label="Reset exploration" onClick={reset} disabled={!Object.keys(trial).length}/>
    </div>
    {analysis.variables.filter(({ indicator }) => !indicator).map(({ key, title, input }) => {
      const points = analysis.scenarios.map(({ title, values }, i) => ({ title, i, value: values[key] }));
      const value = baseline[key];
      const [low, high] = scenarioRange(analysis.scenarios, key);
      const confirmed = analysis.confirmedInputs[key];
      return <div className="what-if-line" key={key}><h3>{title}</h3>
        <Scale points={points} scale={[Math.min(low, confirmed), Math.max(high, confirmed)]} value={value}
          format={inspect(input)?.format} label={title} onChange={(next) => change(key, next)}/>
      </div>;
    })}
  </>;
}

function Outcome({ measure, points, value, format, primary }) {
  const zero = incrementalProfit(measure.title);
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
    points={analysis.rows.map(({ scenario, entries }, index) => ({ title: scenario.title, i: index, value: entries[0].values[i] }))}/>);
}
