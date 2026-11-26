import React, { useState } from 'react';

const alternatives = [
  { value: 0, outcomes: [-250, -140, -95, -30, 0, 20, 50, 100, 175, 220] },
  { value: 2, outcomes: [-180, -90, 20, 110, 170, 210, 295, 365, 470, 570] },
  { value: 5, outcomes: [-430, -210, -80, 70, 190, 300, 440, 625, 800, 960] },
];
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const money = value => dollars.format(value) + 'k';

function percentile(sorted, probability) {
  const index = probability * (sorted.length - 1);
  const lower = Math.floor(index);
  return sorted[lower] + (index - lower) * (sorted[Math.ceil(index)] - sorted[lower]);
}

function summary(outcomes, confidence, target, direction) {
  const tail = (1 - confidence / 100) / 2;
  const reached = direction === 'atLeast' ? value => value >= target : value => value <= target;
  return {
    mean: outcomes.reduce((sum, value) => sum + value, 0) / outcomes.length,
    low: percentile(outcomes, tail),
    high: percentile(outcomes, 1 - tail),
    probability: target === null ? null : outcomes.filter(reached).length / outcomes.length,
  };
}

const left = 60, right = 390, top = 26, bottom = 160;
const outcomeX = value => left + (value + 600) / 1600 * (right - left);
const decisionX = machines => left + machines / 5 * (right - left);
const outcomeY = value => bottom - (value + 600) / 1600 * (bottom - top);

function DistributionChart({ outcomes, low, high, mean, target }) {
  const bins = Array.from({ length: 8 }, (_, i) => {
    const start = -600 + i * 200;
    return { start, count: outcomes.filter(value => value >= start && value < start + 200).length };
  });
  const maxCount = Math.max(...bins.map(({ count }) => count));
  return <figure>
    <figcaption>Outcome distribution · incremental profit</figcaption>
    <svg viewBox="0 0 420 215" aria-label="Histogram of example incremental profit, with percentile coverage, expected outcome and target" role="img">
      <rect className="band" x={outcomeX(low)} width={outcomeX(high) - outcomeX(low)} y={top} height={bottom - top}/>
      {bins.map(({ start, count }) => {
        const height = count / maxCount * (bottom - top);
        return <rect key={start} className="frequency" x={outcomeX(start) + 2} y={bottom - height}
          width={outcomeX(start + 200) - outcomeX(start) - 4} height={height}/>;
      })}
      <line className="mean" x1={outcomeX(mean)} x2={outcomeX(mean)} y1={top} y2={bottom}/>
      {target !== null && target >= -600 && target <= 1000 &&
        <line className="target" x1={outcomeX(target)} x2={outcomeX(target)} y1={top} y2={bottom}/>}
      <path className="axis" d={`M${left} ${top}V${bottom}H${right}`}/>
      <text x={left - 8} y={top + 4} textAnchor="end">{maxCount}</text>
      <text x={left - 8} y={bottom + 4} textAnchor="end">0</text>
      <text x="15" y="104" transform="rotate(-90 15 104)" textAnchor="middle">Count</text>
      {[-600, -200, 200, 600, 1000].map(value => <text key={value} x={outcomeX(value)} y="179" textAnchor="middle">{value}</text>)}
      <text x="225" y="203" textAnchor="middle">Incremental profit ($ thousands)</text>
    </svg>
    <p className="note">Bars show frequency. Shading shows the percentile range. The solid line marks the mean and the dashed line marks the target when in view.</p>
  </figure>;
}

function ComparisonChart({ comparisons, target }) {
  const point = (value, outcome) => decisionX(value) + ',' + outcomeY(outcome);
  const low = comparisons.map(({ value, low }) => point(value, low));
  const high = comparisons.map(({ value, high }) => point(value, high));
  return <figure>
    <figcaption>Decision comparison · incremental profit</figcaption>
    <svg viewBox="0 0 420 215" aria-label="Expected outcome line and percentile band for zero, two and five additional machines" role="img">
      <polygon className="band" points={[...high, ...low.slice().reverse()].join(' ')}/>
      <polyline className="mean" points={comparisons.map(({ value, mean }) => point(value, mean)).join(' ')}/>
      {comparisons.map(({ value, mean }) => <circle key={value} className="frequency" cx={decisionX(value)} cy={outcomeY(mean)} r="4"/>)}
      {target !== null && target >= -600 && target <= 1000 &&
        <line className="target" x1={left} x2={right} y1={outcomeY(target)} y2={outcomeY(target)}/>}
      <path className="axis" d={`M${left} ${top}V${bottom}H${right}`}/>
      {[-600, 0, 1000].map(value => <text key={value} x={left - 8} y={outcomeY(value) + 4} textAnchor="end">{value}</text>)}
      <text x="15" y="99" transform="rotate(-90 15 99)" textAnchor="middle">Profit ($ thousands)</text>
      {comparisons.map(({ value }) => <text key={value} x={decisionX(value)} y="179" textAnchor="middle">{value}</text>)}
      <text x="225" y="203" textAnchor="middle">Additional machines</text>
    </svg>
    <p className="note">The line connects evaluated alternatives. Shading shows their percentile ranges.</p>
  </figure>;
}

export default function ResultsPreview() {
  const [coverage, setCoverage] = useState(80);
  const [selection, setSelection] = useState(0);
  const [targetText, setTargetText] = useState('100');
  const [direction, setDirection] = useState('atLeast');
  const target = targetText.trim() && Number.isFinite(Number(targetText)) ? Number(targetText) : null;
  const comparisons = alternatives.map(({ value, outcomes }) => ({ value, ...summary(outcomes, coverage, target, direction) }));
  const { mean, low, high, probability } = comparisons[selection];
  const chance = value => value === null ? '—' : Math.round(value * 100) + '%';
  return <section className="simulation-preview" aria-labelledby="preview-heading">
    <h2 id="preview-heading">Results design preview</h2>
    <p className="note">Illustrative outcomes from a fixed example. Confidence level is central percentile coverage under the model assumptions.</p>
    <div className="simulation-preview-controls">
      <label>Confidence level · {coverage}%<input type="range" min="50" max="99" value={coverage}
        aria-label="Confidence level" onChange={(event) => setCoverage(Number(event.target.value))}/></label>
      <label>Objective direction<select aria-label="Objective direction" value={direction} onChange={(event) => setDirection(event.target.value)}>
        <option value="atLeast">At least</option><option value="atMost">At most</option>
      </select></label>
      <label>Target ($ thousands)<input type="number" step="any" value={targetText} onChange={(event) => setTargetText(event.target.value)}/></label>
      <label>Additional machines<select value={selection} onChange={(event) => setSelection(Number(event.target.value))}>
        {alternatives.map(({ value }, index) => <option key={value} value={index}>{value}</option>)}
      </select></label>
    </div>
    <dl className="simulation-metrics">
      <div><dt>Expected outcome</dt><dd>{money(mean)}</dd></div>
      <div><dt>{coverage}% percentile range</dt><dd>{money(low)} to {money(high)}</dd></div>
      <div><dt>Chance of meeting target</dt><dd>{chance(probability)}</dd></div>
    </dl>
    <div className="simulation-plots">
      <DistributionChart outcomes={alternatives[selection].outcomes} {...{ low, high, mean, target }}/>
      <ComparisonChart {...{ comparisons, target }}/>
    </div>
    <div className="table-wrap"><table className="mapping-table compact-mapping">
      <caption>Illustrative decision comparison</caption>
      <thead><tr><th>Additional machines</th><th>Expected profit</th><th>{coverage}% percentile range</th><th>Chance of meeting target</th></tr></thead>
      <tbody>{comparisons.map(({ value, mean, low, high, probability }) => <tr key={value}><th scope="row">{value}</th>
        <td>{money(mean)}</td><td>{money(low)} to {money(high)}</td><td>{chance(probability)}</td></tr>)}</tbody>
    </table></div>
  </section>;
}
