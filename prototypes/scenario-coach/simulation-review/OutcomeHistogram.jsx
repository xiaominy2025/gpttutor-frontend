import React, { useId, useMemo } from 'react';
import { histogram, likelihood, outcomeDomain } from './result-exploration.js';
import { probabilityDisplay } from './presentation.js';

const exactProbability = new Intl.NumberFormat('en', {style:'percent', maximumFractionDigits:6});
export function OutcomeHistogram({outcomes, mean, low, high, target, mode, coverage, label, decision, format, ticks, draws}) {
  const id = useId();
  const confidence = mode !== 'likelihood';
  const minimum = outcomes[0], maximum = outcomes.at(-1);
  const axis = outcomeDomain(minimum, maximum);
  const reference = confidence || target === null ? mean : target;
  const bins = useMemo(() => histogram(outcomes, reference), [outcomes, reference]);
  const peak = Math.max(...bins.map(({density}) => density ?? 0));
  const left = 48, right = 442, top = 32, bottom = 154;
  const x = value => left + value * (right-left);
  const locate = value => x(axis.position(value));
  const centered = locate;
  const inRange = target !== null && target >= minimum && target <= maximum;
  const probabilities = !confidence && target !== null ? likelihood(outcomes, target) : null;
  const bars = bins.map(({start,end,count,below,density}, i) => {
    const color = below ? 'outcome-below' : 'outcome-above';
    if (density === null) return <circle key={i} className={color} data-count={count} cx={x((start+end)/2)} cy={bottom-3} r="4">
      <title>{count} of {outcomes.length} at {format(axis.value((start+end)/2))}</title>
    </circle>;
    const bar = peak && Number.isFinite(peak) ? (bottom-top)*density/peak : density === Infinity ? bottom-top : 0;
    return <rect key={i} data-count={count} data-density={density} x={x(start)} width={x(end)-x(start)} y={bottom-bar}
      height={bar} className={color}>
      <title>{format(axis.value(start))} to {format(axis.value(end))} · {count} of {outcomes.length} · density {density}</title>
    </rect>;
  });
  const line = (value, className) => <line className={className} x1={locate(value)} x2={locate(value)} y1={top} y2={bottom}/>;
  const lowerX = centered(low), upperX = centered(high);
  const detail = draws.toLocaleString() + ' runs. Density is bin frequency divided by run count and bin width. Red is below ' +
    (confidence ? 'expected outcome' : 'target') + '; green is at or above it.';
  return <figure className="outcome-histogram" data-mode={confidence ? 'confidence' : 'likelihood'}>
    <figcaption>{label} <span className="mapping-info" tabIndex={0} data-tooltip={detail} aria-label={detail}>ⓘ</span></figcaption>
    {decision && <p className="outcome-subtitle">{decision}</p>}
    <svg viewBox="0 0 490 234" role="img" aria-label={label + ' empirical probability density histogram'}>
      <defs><clipPath id={id}><rect x={locate(low)} y={top} width={Math.max(0,locate(high)-locate(low))} height={bottom-top}/></clipPath></defs>
      <g opacity={confidence && !axis.constant ? '.32' : '1'}>{bars}</g>
      {confidence && !axis.constant && <g clipPath={'url(#'+id+')'} aria-hidden="true">{bars}</g>}
      <path className="axis" d={`M${left} ${top}V${bottom}H${right}`}/>
      <text x="15" y="94" textAnchor="middle" transform="rotate(-90 15 94)">{axis.constant ? 'Point mass' : 'Probability density'}</text>
      {confidence && <>{line(low,'outcome-bound')}{high !== low && line(high,'outcome-bound')}</>}
      {line(mean,'outcome-mean')}
      {!confidence && inRange && line(target,'outcome-target')}
      <text className="outcome-reference" x={centered(mean)} y="19" textAnchor="middle">Expected {ticks(mean)}<title>{format(mean)}</title></text>
      {axis.constant ? <text x={locate(mean)} y="173" textAnchor="middle">{ticks(mean)}</text> : <>
        <text x={left} y="173">{ticks(minimum)}</text>
        <text x={right} y="173" textAnchor="end">{ticks(maximum)}</text>
      </>}
      {confidence && <>
        <text className="outcome-reference outcome-lower-label" x={lowerX} y="192" textAnchor="middle">{ticks(low)}<title>Lower {format(low)}</title></text>
        {high !== low && <text className="outcome-reference outcome-upper-label" x={upperX} y={upperX-lowerX < 95 ? 208 : 192}
          textAnchor="middle">{ticks(high)}<title>Upper {format(high)}</title></text>}
        <text x={(lowerX+upperX)/2} y="228" textAnchor="middle">{coverage}% central range</text>
      </>}
      {probabilities && <>
        <text className="outcome-reference" x={inRange ? centered(target) : target < minimum ? left : right}
          y="193" textAnchor={inRange ? 'middle' : target < minimum ? 'start' : 'end'}>
          Target {ticks(target)}{!inRange && (target < minimum ? ' · below range' : ' · above range')}<title>{format(target)}</title>
        </text>
        <text x={left} y="218">{probabilityDisplay(probabilities.below)} below<title>{exactProbability.format(probabilities.below)} below target</title></text>
        <text x={right} y="218" textAnchor="end">{probabilityDisplay(probabilities.atOrAbove)} at or above<title>{exactProbability.format(probabilities.atOrAbove)} at or above target</title></text>
      </>}
    </svg>
  </figure>;
}
