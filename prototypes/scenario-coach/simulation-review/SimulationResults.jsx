import React, { useMemo, useState } from 'react';
import { formatExcelValue } from '../excel-display.js';
import { expectedOutcome, summarize } from './outcomes.js';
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
    <p className="note">Vertical scale: {outputLabel}. The line connects evaluated alternatives. Shading shows their percentile ranges.</p>
  </figure>;
}

export default function SimulationResults({ result, outputLabel, outputFormat, decisionLabel, decisionFormat, initialDirection, uncertaintyLabels }) {
  const [coverage, setCoverage] = useState(80);
  const [selected, setSelected] = useState(0);
  const [targetText, setTargetText] = useState('');
  const [direction, setDirection] = useState(initialDirection === 'min' ? 'min' : 'max');
  const target = targetText.trim() && Number.isFinite(Number(targetText)) ? Number(targetText) : null;
  const incomplete = result.series.some(({ invalid }) => invalid > 0);
  const means = useMemo(() => incomplete ? [] : result.series.map(({ outcomes }) => expectedOutcome(outcomes)), [result, incomplete]);
  const format = value => money(value, outputFormat);
  const alt = value => money(value, decisionFormat);
  const chance = value => value === null ? '—' : probability.format(value);
  const runInfo = <p className="note">{result.draws.toLocaleString()} draws per alternative · Seed {result.seed} · {result.samplingVersion}</p>;

  if (incomplete) return <section className="simulation-preview" aria-labelledby="simulation-results">
    <h2 id="simulation-results">Simulation incomplete</h2>{runInfo}
    <p role="alert">Some trials did not produce a finite numerical outcome. Statistics and decision bands are withheld for this run.</p>
    <ul>{result.series.map(({ value, invalid }) => <li key={value ?? 'reference'}>
      {decisionLabel ? alt(value) + ' · ' : ''}{invalid.toLocaleString()} of {result.draws.toLocaleString()} trials invalid
    </li>)}</ul>
  </section>;

  const comparisons = result.series.map(({ value, outcomes }, i) =>
    ({ value, mean: means[i], ...summarize(outcomes, coverage, target, direction) }));
  const { mean, low, high, probability: achieved } = comparisons[selected];
  return <section className="simulation-preview" aria-labelledby="simulation-results">
    <h2 id="simulation-results">Simulation results · {outputLabel}</h2>{runInfo}
    <p className="note">Confidence level is central percentile coverage of outcomes under the confirmed assumptions.
      Statistical confidence intervals describe uncertainty in estimated parameters.</p>
    <div className="simulation-preview-controls">
      <label>Confidence level · {coverage}%<input type="range" min="50" max="99" value={coverage}
        aria-label="Confidence level" onChange={(event) => setCoverage(Number(event.target.value))}/></label>
      <label>Objective<select aria-label="Objective direction" value={direction} onChange={(event) => setDirection(event.target.value)}>
        <option value="max">At least (maximize)</option><option value="min">At most (minimize)</option>
      </select></label>
      <label>Economic target<input type="number" step="any" value={targetText} onChange={(event) => setTargetText(event.target.value)}/>
        <small>Underlying workbook units</small></label>
      {decisionLabel && <label>{decisionLabel}<select aria-label="Displayed decision alternative" value={selected}
        onChange={(event) => setSelected(Number(event.target.value))}>
        {comparisons.map(({ value }, index) => <option key={value} value={index}>{alt(value)}</option>)}
      </select></label>}
    </div>
    <dl className="simulation-metrics">
      <div><dt>Expected outcome</dt><dd>{format(mean)}</dd></div>
      <div><dt>{coverage}% percentile range</dt><dd>{format(low)} to {format(high)}</dd></div>
      <div><dt>Chance of meeting target</dt><dd>{chance(achieved)}</dd></div>
    </dl>
    <div className="simulation-plots">
      <DistributionChart outcomes={result.series[selected].outcomes} bounds={{ low, high }} mean={mean} target={target}
        format={outputFormat} label={outputLabel}/>
      {decisionLabel && <DecisionChart series={result.series} {...{ comparisons, target, outputFormat, decisionFormat, decisionLabel, outputLabel }}/>}
    </div>
    {decisionLabel && <div className="table-wrap"><table className="mapping-table compact-mapping">
      <caption>Decision trade-offs</caption>
      <thead><tr><th scope="col">{decisionLabel}</th><th scope="col">Expected outcome</th>
        <th scope="col">{coverage}% lower to upper outcome</th><th scope="col">Chance of meeting target</th></tr></thead>
      <tbody>{comparisons.map(({ value, mean, low, high, probability: reached }) => <tr key={value}>
        <th scope="row">{alt(value)}</th><td>{format(mean)}</td><td>{direction === "max" ? <strong>{format(low)}</strong> : format(low)} to {direction === "min" ? <strong>{format(high)}</strong> : format(high)}</td><td>{chance(reached)}</td>
      </tr>)}</tbody>
    </table><p className="note">The emphasized endpoint is the adverse outcome bound for the selected objective direction.</p></div>}
    <SensitivityRanking scores={result.series[selected].sensitivity} labels={uncertaintyLabels}/>
  </section>;
}
