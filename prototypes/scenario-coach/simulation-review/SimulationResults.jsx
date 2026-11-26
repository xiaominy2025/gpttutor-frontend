import React, { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { formatExcelValue } from '../excel-display.js';
import { decisionEvidence } from './decision-evidence.js';
import DecisionSupport from './DecisionSupport.jsx';
import SensitivityRanking from './SensitivityRanking.jsx';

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

function DistributionChart({ outcomes, bounds, mean, target, format, label }) {
  const axis = domain(outcomes[0], outcomes.at(-1));
  const x = value => left + axis.ratio(value) * (right - left);
  const binCount = outcomes[0] === outcomes.at(-1) ? 1 : Math.min(14, Math.max(4, Math.ceil(Math.sqrt(outcomes.length))));
  const counts = useMemo(() => {
    const bins = Array(binCount).fill(0);
    for (const outcome of outcomes) bins[Math.min(binCount - 1, Math.floor(axis.ratio(outcome) * binCount))]++;
    return bins;
  }, [outcomes, binCount]);
  const height = Math.max(...counts);
  const width = (right - left) / binCount;
  return <figure>
    <figcaption>Outcome distribution</figcaption>
    <svg viewBox="0 0 480 212" role="img" aria-label="Simulated outcome histogram with expected outcome, percentile range and target marker">
      <rect className="band" x={x(bounds.low)} y={top} width={x(bounds.high) - x(bounds.low)} height={bottom - top}/>
      {counts.map((count, i) => {
        const bar = (bottom - top) * count / height;
        return <rect key={i} className="frequency" x={left + width * i + 1} y={bottom - bar} width={width - 2} height={bar}/>;
      })}
      <line className="mean" x1={x(mean)} x2={x(mean)} y1={top} y2={bottom}/>
      {target !== null && axis.ratio(target) >= 0 && axis.ratio(target) <= 1 &&
        <line className="target" x1={x(target)} x2={x(target)} y1={top} y2={bottom}/>}
      <path className="axis" d={`M${left} ${top}V${bottom}H${right}`}/>
      <text x={left - 8} y={top + 4} textAnchor="end">{height}</text>
      <text x={left - 8} y={bottom + 4} textAnchor="end">0</text>
      <text x="18" y="85" transform="rotate(-90 18 85)" textAnchor="middle">Trial count</text>
      {axis.ticks.map(value => <text key={value} x={x(value)} y="170" textAnchor="middle">{tickFormat(value, format)}</text>)}
    </svg>
    <div className="simulation-axis-label">{label}</div>
    <p className="note">Shading shows the percentile range. The solid line marks the mean, and the dashed line marks the target when in view.</p>
  </figure>;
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

export function SimulationViewControls({ view, setView, outputLabel, outputFormat }) {
  const update = (field, value) => setView(prior => ({ ...prior, [field]: value }));
  return <div className="simulation-preview-controls">
    <label data-tooltip="Central percentile coverage of simulated outcomes. Statistical confidence intervals estimate uncertainty in a parameter.">Confidence level · {view.coverage}%<input type="range" min="50" max="99" value={view.coverage}
      aria-label="Confidence level" onChange={event => update('coverage', Number(event.target.value))}/></label>
    <label>Target direction<select aria-label="Target direction" value={view.direction}
      onChange={event => update('direction', event.target.value)}>
      <option value="max">At least</option><option value="min">At most</option>
    </select></label>
    <label>Economic target (optional)<input type="number" step="any" value={view.targetText}
      onChange={event => update('targetText', event.target.value.slice(0,100))}/>
      <small>{outputFormat?.includes('%') ? 'Decimal for percentage outcomes (0.06 = 6%)' : 'Same units as ' + outputLabel}</small>
    </label>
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
  const { mean, low, high, probability: achieved } = comparisons[selected];
  const distribution = <DistributionChart outcomes={result.series[selected].outcomes} bounds={{ low, high }} mean={mean} target={target}
    format={outputFormat} label={outputLabel}/>;
  const decisionChart = decisionLabel && result.series.length > 1 && <DecisionChart series={result.series} {...{ comparisons, target, outputFormat, decisionFormat, decisionLabel, outputLabel }}/>;
  const charts = <div className="simulation-plots">{distribution}{decisionChart}</div>;

  return <>
    {slots.simulationOutcome && createPortal(<div id="simulation-results" className="simulation-preview">
      <h3>{outputLabel}</h3>{runInfo}
      {decisionLabel && result.series.length === 1 && <p className="note">Current decision · {decisionLabel} {alt(comparisons[0].value)}</p>}
      {decisionChart && <label>Displayed decision · {decisionLabel}<select aria-label="Displayed decision alternative" value={selected}
        onChange={event => { const next = Number(event.target.value); setView(prior => ({ ...prior, selected: next })); }}>
        {comparisons.map(({ value }, index) => <option key={value} value={index}>{alt(value)}</option>)}
      </select></label>}
      <dl className="simulation-metrics">
        <div><dt>Expected outcome</dt><dd>{format(mean)}</dd></div>
        <div><dt>{coverage}% percentile range</dt><dd>{format(low)} to {format(high)}</dd></div>
        {target !== null && <div><dt>Chance of meeting target</dt><dd>{chance(achieved)}</dd></div>}
      </dl>
      <div className="simulation-plots">{distribution}</div>
      <SensitivityRanking scores={result.series[selected].sensitivity} labels={uncertaintyLabels}/>
    </div>, slots.simulationOutcome)}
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
    <DecisionSupport {...support} {...{ evidence, format, chance, charts }} alternative={alt}/>
  </>;
}
