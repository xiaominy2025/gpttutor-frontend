import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { incrementalProfit, sensitivitySampler } from './current-sensitivity.js';
import { compactValue, exactValue, matchReferenceScenario, performanceColor, performanceDirection,
  scenarioCurveColor, scenarioCurveRegions, zeroCrossings } from './analytical-display.js';
import { scenarioColor } from './WhatIfWorkspace.jsx';

const fraction = (value, low, high) => high === low ? .5 : (value - low) / (high - low);
const pct = (ratio) => ratio * 100 + '%';

function Tornado({ curves, current, active, choose, format, exact, direction }) {
  const minimum = Math.min(current, ...curves.map(({ min }) => min));
  const maximum = Math.max(current, ...curves.map(({ max }) => max));
  const position = (value) => fraction(value, minimum, maximum);
  const shade = (value) => performanceColor(value, current, direction, '#E9B5B5', '#9ACBBD', '#AAB8B7');
  return <div className="tornado" role="region" aria-label="Tornado chart" data-baseline={current}
    style={{ '--baseline-x': position(current) }}>
    <h3>Static sensitivity</h3>
    <p className="note sensitivity-caption">Other variables held at confirmed baseline values.</p>
    <div className="tornado-rows">
      {curves.map(({ variable, min, max, spread }) => {
        const split = Math.min(max, Math.max(min, current));
        return <button type="button" className="tornado-row" key={variable.key} aria-pressed={active === variable.key}
          aria-label={variable.title + ': ' + exact(min) + ' to ' + exact(max)}
          data-variable={variable.key} data-min={min} data-max={max} data-spread={spread} onClick={() => choose(variable.key)}>
          <span className="tornado-label">{variable.title}</span>
          <span className="tornado-plot" aria-hidden="true">
            <span className="tornado-track">
              {[[min, split], [split, max]].filter(([a, b]) => b > a).map(([a, b]) =>
                <i key={a} style={{ background: shade((a + b) / 2), left: pct(position(a)), width: pct(position(b) - position(a)) }}/>)}
              {min === max && <i className="tornado-flat" style={{ left: pct(position(min)) }}/>}
            </span>
            <span className="tornado-low" style={{ '--endpoint': pct(position(min)) }} title={exact(min)}>{format(min)}</span>
            {min !== max && <span className="tornado-high" style={{ '--endpoint': pct(position(max)) }} title={exact(max)}>{format(max)}</span>}
          </span>
        </button>;
      })}
    </div>
    <p className="tornado-baseline" title={exact(current)} tabIndex={0}>Baseline {format(current)}
      <span className="analytical-tooltip" aria-hidden="true">{exact(current)}</span></p>
  </div>;
}

function DetailCurve({ curve, input, confirmed, current, inputFormat, inputExact, format, exact, zero, measureTitle, regions }) {
  const container = useRef(null);
  const [width, setWidth] = useState(480);
  useLayoutEffect(() => {
    const element = container.current;
    const update = () => { if (element.clientWidth) setWidth(element.clientWidth); };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const leftGutter = 63, rightEdge = width - 24;
  const { variable, points, references, min, max, referenceOutcome } = curve;
  const left = Math.min(points[0].x, confirmed), right = Math.max(points.at(-1).x, confirmed);
  const metrics = [min, max, referenceOutcome, ...(zero ? [0] : [])].filter(Number.isFinite);
  const lower = Math.min(...metrics), upper = Math.max(...metrics);
  const margin = (upper - lower) * .08;
  const bottom = Math.min(current, lower - margin), top = Math.max(current, upper + margin);
  const x = (value) => leftGutter + (rightEdge - leftGutter) * fraction(value, left, right);
  const y = (value) => 143 - 109 * fraction(value, bottom, top);
  const xTicks = [...new Set([left, left + (right - left) / 2, right])];
  const yTicks = [...new Set([lower, upper, ...(!zero ? [lower + (upper - lower) / 2] : [])])];
  const crossings = zero ? zeroCrossings(points) : [];
  const cx = x(input), cy = y(current);
  const labelRight = cx < width * .63;
  const labelY = cy < 61 ? cy + 25 : cy - 15;
  return <div ref={container} className="sensitivity-detail" data-selected={variable.title} data-reference={referenceOutcome}>
    <h3>Dynamic sensitivity · {variable.title}</h3>
    <p className="note sensitivity-caption">Other variables held at current trial values.</p>
    <svg viewBox={'0 0 ' + width + ' 175'} role="img" aria-label={'Sensitivity curve for ' + variable.title}
      data-plot-width={rightEdge - leftGutter}>
      <title>One-variable evaluations at current trial assumptions</title>
      <text x={leftGutter} y="15">{measureTitle}</text>
      {yTicks.map((tick) => <g key={tick}><line className="chart-gridline" x1={leftGutter} x2={rightEdge} y1={y(tick)} y2={y(tick)}/>
        <text x={leftGutter - 6} textAnchor="end" y={y(tick) + 4}>{format(tick)}<title>{exact(tick)}</title></text></g>)}
      {zero && <line className="chart-zero" x1={leftGutter} x2={rightEdge} y1={y(0)} y2={y(0)}><title>Zero incremental profit</title></line>}
      {xTicks.map((tick) => <text key={tick} x={x(tick)} y="164" textAnchor="middle">{inputFormat(tick)}<title>{inputExact(tick)}</title></text>)}
      {points.length === 1 && <circle cx={x(points[0].x)} cy={y(points[0].y)} r="3" fill="#537D90"/>}
      {points.slice(1).map((b, i) => {
        const a = points[i];
        return <line key={i} className="sensitivity-curve-line" stroke={scenarioCurveColor((a.x + b.x) / 2, regions)}
          data-start={a.x} data-end={b.x}
          x1={x(a.x)} y1={y(a.y)} x2={x(b.x)} y2={y(b.y)}/>;
      })}
      {references.map(({ title, i, x: value, y: outcome }, index) => {
        const samePosition = references.slice(0, index).filter((point) => point.x === value).length;
        const sx = x(value), sy = Math.max(19, y(outcome) - samePosition * 7);
        const detail = title + ' one-variable point · ' + inputExact(value) + ' · ' + exact(outcome);
        return <path key={i} tabIndex="0" className="sensitivity-scenario" data-input={value} data-outcome={outcome}
          data-plot-x={sx} fill={scenarioColor(i)} d={'M'+(sx-5)+' '+(sy-9)+'h10l-5 7z'} aria-label={detail}>
          <title>{detail}</title>
        </path>;
      })}
      {crossings.map((value, i) => <g className="sensitivity-crossing" key={value} tabIndex="0"
        aria-label={'Approximate zero crossing ' + inputExact(value)}>
        <title>Approximate zero crossing · {inputExact(value)}</title>
        <circle cx={x(value)} cy={y(0)} r="3"/>
        <text x={x(value) + (x(value) < width - 72 && (i % 2 === 0 || x(value) < 105) ? 5 : -5)}
          y={y(0) + (i % 2 === 0 ? 16 : -9)}
          textAnchor={x(value) < width - 72 && (i % 2 === 0 || x(value) < 105) ? 'start' : 'end'}>{inputFormat(value)}</text>
      </g>)}
      <g className="sensitivity-trial" tabIndex="0" aria-label={'Current trial · ' + inputExact(input) + ' · ' + exact(current)}>
        <title>Current trial · {inputExact(input)} · {exact(current)}</title>
        <line x1={cx} y1={cy} x2={cx + (labelRight ? 8 : -8)} y2={labelY - 4}/>
        <circle className="sensitivity-current" cx={cx} cy={cy} r="5" data-value={current}/>
        <text x={cx + (labelRight ? 11 : -11)} y={labelY} textAnchor={labelRight ? 'start' : 'end'}>
          {inputFormat(input)}, {format(current)}
        </text>
      </g>
    </svg>
  </div>;
}

export default function SensitivityPanel({ analysis, baseline, live, variable, staticResult, choose, inspect, open }) {
  const sampler = useMemo(() => sensitivitySampler(analysis), [analysis]);
  if (!open) return null;
  if (!sampler.variables.length) return <p>No controllable uncertainty variables are mapped.</p>;
  const measure = analysis.measures[0];
  const measureFormat = inspect(measure.cells[0])?.format;
  const format = (value) => compactValue(value, measureFormat);
  const exact = (value) => exactValue(value, measureFormat);
  const direction = performanceDirection(measure.title, analysis.direction);
  let curve, error;
  if (variable && live) {
    try { curve = sampler.sample(variable, baseline); }
    catch (failure) { error = failure.message; }
  }
  const inputFormat = inspect(variable?.input)?.format;
  const reference = matchReferenceScenario(analysis.scenarios, analysis.confirmedInputs);
  const regions = curve ? scenarioCurveRegions(analysis, curve, direction, reference) : null;
  return <>
    {staticResult.curves && <Tornado curves={staticResult.curves} current={staticResult.baseline}
      active={variable?.key} choose={choose} format={format} exact={exact} direction={direction}/>}
    {staticResult.error && <p role="alert">{staticResult.error}</p>}
    {curve && <DetailCurve curve={curve} input={baseline[variable.key]} confirmed={analysis.confirmedInputs[variable.key]}
      current={live.values[0]} format={format} exact={exact}
      inputFormat={(value) => compactValue(value, inputFormat)} inputExact={(value) => exactValue(value, inputFormat)}
      zero={incrementalProfit(measure.title)} regions={regions} measureTitle={measure.title}/>}
    {error && <p role="alert">{error}</p>}
  </>;
}
