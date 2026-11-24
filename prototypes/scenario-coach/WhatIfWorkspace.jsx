import React, { useLayoutEffect, useState } from 'react';
import IconAction from './IconAction.jsx';
import { scenarioRange } from './current-sensitivity.js';
import { compactValue, exactValue, matchReferenceScenario, performanceColor, performanceDirection } from './analytical-display.js';

const scenarioColors = ['#537D90', '#C77968', '#8064A2', '#6B8151', '#A47D3B', '#568D91',
  '#9B6481', '#657787', '#8A7967', '#A16445'];
export const scenarioColor = (index) => scenarioColors[index] ?? 'hsl(' + (index * 137.508 % 360) + ' 26% 42%)';

export function PanelHeading({ title, id, open, toggle, disabled, children }) {
  return <div className="workspace-panel-header">
    <h2><button type="button" className="panel-toggle" aria-expanded={Boolean(open)} aria-controls={id} disabled={disabled} onClick={toggle}>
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

export function OutcomeScale({ points, scale, value, format, label, onChange, reference, direction, extent }) {
  const movable = Boolean(onChange);
  const renderValue = (number) => compactValue(number, format);
  const markers = referenceMarkers(points, scale);
  const sharesTrial = (other) => movable && value != null &&
    Math.abs(other - value) <= 8 * Number.EPSILON * Math.max(1, Math.abs(other), Math.abs(value));
  const x = value == null ? null : position(scale, value);
  const laneCount = 1 + Math.max(...markers.map(({ lane }) => lane));
  const boundary = position(scale, reference);
  const shade = (value) => performanceColor(value, reference, direction, '#E9B5B5', '#9ACBBD', '#AAB8B7');
  let background;
  if (extent) {
    const [min, max] = extent;
    const split = Number.isFinite(reference) ? Math.max(min, Math.min(max, reference)) : max;
    const start = percent(position(scale, min)), end = percent(position(scale, max));
    const edge = percent(position(scale, split));
    background = 'linear-gradient(to right, #edf1f2 ' + start + ', ' +
      shade((min + split) / 2) + ' ' + start + ' ' + edge + ', ' +
      shade((split + max) / 2) + ' ' + edge + ' ' + end + ', #edf1f2 ' + end + ')';
  } else if (direction && Number.isFinite(reference) && scale[0] !== scale[1]) {
    background = 'linear-gradient(to right, ' + shade(scale[0]) + ' ' + percent(boundary) + ', ' +
      shade(scale[1]) + ' ' + percent(boundary) + ')';
  }
  return <div className="what-if-scale" data-output={!movable} style={{ '--marker-lanes': laneCount }}>
    <div className="what-if-plot">
      <div className="what-if-track" data-reference={direction ? reference : undefined}
        title={direction && Number.isFinite(reference) ? 'Scenario reference · ' + exactValue(reference, format) : undefined}
        style={background ? { background } : undefined}/>
      {markers.map(({ value, x, lane, scenarios }) => {
        const detail = scenarios.map(({ title }) => title).join(', ') + ' · ' + exactValue(value, format);
        return <React.Fragment key={value}>
          <span tabIndex={0} className="what-if-reference" data-value={value} data-coincides={sharesTrial(value) || undefined}
            style={{ left: percent(x) }}
            aria-label={detail} title={detail}><span aria-hidden="true" className="what-if-triangles">
              {scenarios.map(({ i }) => <i key={i} data-scenario={i} style={{ '--scenario-color': scenarioColor(i) }}/>)}
            </span><span className="what-if-tooltip" aria-hidden="true">{detail}</span></span>
          <span aria-hidden="true" className="what-if-reference-label" hidden={sharesTrial(value)}
            style={{ left: percent(x), '--marker-lane': lane, '--label-shift': x < 12 ? '0%' : x > 88 ? '-100%' : '-50%' }}>{renderValue(value)}</span>
          {lane > 0 && !sharesTrial(value) && <span aria-hidden="true" className="what-if-marker-lead"
            style={{ left: percent(x), '--marker-lane': lane }}/>}
        </React.Fragment>;
      })}
      {movable && <input type="range" aria-label={label + ' slider'} aria-valuetext={renderValue(value)} title={exactValue(value, format)}
        min={scale[0]} max={scale[1]} step="any" value={value} disabled={scale[0] === scale[1]}
        onChange={(event) => onChange(Number(event.target.value))}/>}
      {(!movable || scale[0] === scale[1]) && x !== null &&
        <span className="what-if-current" aria-hidden="true" style={{ left: percent(x) }}/>}
      {x !== null && <output className="what-if-value" aria-label={'Current ' + label} data-value={value} tabIndex={0}
        style={{ '--value-position': percent(x) }} title={exactValue(value, format)} aria-live="off">{renderValue(value)}
        <span className="analytical-tooltip" aria-hidden="true">{exactValue(value, format)}</span></output>}
    </div>
  </div>;
}

export function ScenarioLegend({ scenarios, showTrial = true }) {
  return <ul className="scenario-legend" aria-label="Scenario colors">
    {scenarios.map(({ title }, i) => <li key={i}><i style={{ '--scenario-color': scenarioColor(i) }} aria-hidden="true"/>{title}</li>)}
    {showTrial && <li><i className="trial-legend" aria-hidden="true"/>Trial</li>}
  </ul>;
}

export function WhatIfInputs({ analysis, trial, baseline, change, reset, inspect, selected }) {
  return <>
    <div className="what-if-controls">
      <ScenarioLegend scenarios={analysis.scenarios}/>
      <IconAction icon="reset" label="Reset exploration" onClick={reset} disabled={!Object.keys(trial).length}/>
    </div>
    {analysis.variables.filter(({ indicator }) => !indicator).map(({ key, title, input }) => {
      const points = analysis.scenarios.map(({ title, values }, i) => ({ title, i, value: values[key] }));
      const value = baseline[key];
      const [low, high] = scenarioRange(analysis.scenarios, key);
      const confirmed = analysis.confirmedInputs[key];
      return <div className="what-if-line" key={key} data-selected={selected === key}><h3>{title}</h3>
        <OutcomeScale points={points} scale={[Math.min(low, confirmed), Math.max(high, confirmed)]} value={value}
          format={inspect(input)?.format} label={title} onChange={(next) => change(key, next)}/>
      </div>;
    })}
  </>;
}

function Outcome({ measure, points, value, format, primary, reference, direction, scenarios }) {
  const [low, high] = bounds(points.map((point) => point.value));
  const [extent, setExtent] = useState([low, high]);
  const minimum = Math.min(low, extent[0]), maximum = Math.max(high, extent[1]);
  const padding = Math.max((maximum - minimum) * .12, Math.abs(value ?? 0) * .002);
  const scale = [value != null && value < minimum ? value - padding : minimum,
    value != null && value > maximum ? value + padding : maximum];
  useLayoutEffect(() => {
    if (scale[0] !== extent[0] || scale[1] !== extent[1]) setExtent(scale);
  }, [scale[0], scale[1], extent]);
  return <div className="what-if-line" data-primary={primary}><h3>{measure.title}</h3>
    {primary && <ScenarioLegend scenarios={scenarios}/>}
    <OutcomeScale points={points} scale={scale} value={value} format={format} label={measure.title} direction={direction} reference={reference}/>
  </div>;
}

export function WhatIfResults({ analysis, live, inspect }) {
  const reference = matchReferenceScenario(analysis.scenarios, analysis.confirmedInputs);
  return analysis.measures.map((measure, i) => <Outcome key={i} measure={measure} primary={i === 0} scenarios={analysis.scenarios}
    direction={i === 0 ? performanceDirection(measure.title, analysis.direction) : null}
    reference={reference === null ? undefined : analysis.rows[reference].entries[0].values[i]}
    format={inspect(measure.cells[0])?.format} value={live?.values[i]}
    points={analysis.rows.map(({ scenario, entries }, index) => ({ title: scenario.title, i: index, value: entries[0].values[i] }))}/>);
}
