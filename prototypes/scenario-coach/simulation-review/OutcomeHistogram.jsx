import React, { useId, useMemo } from 'react';
import { histogram, likelihood, outcomeDomain } from './result-exploration.js';

const pct = new Intl.NumberFormat('en', {style:'percent', maximumFractionDigits:2});
export function OutcomeHistogram({outcomes, mean, low, high, target, mode, coverage, label, decision, format, ticks, draws}) {
  const id = useId();
  const confidence = mode !== 'likelihood';
  const axis = outcomeDomain(outcomes[0], outcomes.at(-1));
  const bins = useMemo(() => histogram(outcomes, mean), [outcomes, mean]);
  const peak = Math.max(...bins.map(({count}) => count));
  const left = 48, right = 454, top = 31, bottom = 155;
  const x = value => left + value * (right-left);
  const locate = value => x(axis.position(value));
  const targetInRange = target !== null && target >= outcomes[0] && target <= outcomes.at(-1);
  const probabilities = target === null ? null : likelihood(outcomes, target);
  const bars = bins.map(({start,end,count,below}, i) =>
    <rect key={i} data-count={count} x={x(start)} width={x(end)-x(start)} y={bottom - (bottom-top)*count/peak}
      height={(bottom-top)*count/peak} className={below ? 'outcome-below' : 'outcome-above'}/>);
  const anchor = point => point < 150 ? 'start' : point > 355 ? 'end' : 'middle';
  const line = (value, className) => <line className={className} x1={locate(value)} x2={locate(value)} y1={top} y2={bottom}/>;
  const detail = draws.toLocaleString() + ' simulation runs. The histogram counts actual simulated outcomes. Confidence shows central empirical percentile coverage.';
  return <figure className="outcome-histogram" data-mode={confidence ? 'confidence' : 'likelihood'}>
    <figcaption>{label} <span className="mapping-info" tabIndex={0} data-tooltip={detail} aria-label={detail}>ⓘ</span></figcaption>
    {decision && <p className="outcome-subtitle">{decision}</p>}
    <div className="outcome-mode-caption">
      {confidence ? <strong>{coverage}% central range</strong> : probabilities && <>
        <span><strong>{pct.format(probabilities.below)}</strong> below target</span>
        <span><strong>{pct.format(probabilities.atOrAbove)}</strong> at or above target</span>
      </>}
    </div>
    <svg viewBox="0 0 490 212" role="img" aria-label={label + ' empirical outcome histogram'}>
      <title>Outcome frequencies and expected outcome</title>
      <defs><clipPath id={id}><rect x={locate(low)} y={top} width={Math.max(0,locate(high)-locate(low))} height={bottom-top}/></clipPath></defs>
      <g opacity={confidence && !axis.constant ? '.34' : '1'}>{bars}</g>
      {confidence && !axis.constant && <g clipPath={'url(#'+id+')'} aria-hidden="true">{bars}</g>}
      <path className="axis" d={`M${left} ${top}V${bottom}H${right}`}/>
      <text x={left-6} y={top+4} textAnchor="end">{peak}</text>
      <text x={left-6} y={bottom+4} textAnchor="end">0</text>
      {confidence && <>{line(low,'outcome-bound')}{high !== low && line(high,'outcome-bound')}</>}
      {line(mean,'outcome-mean')}
      {!confidence && targetInRange && line(target,'outcome-target')}
      <text className="outcome-reference" x={locate(mean)} y="19" textAnchor={anchor(locate(mean))}>Expected {format(mean)}</text>
      {axis.constant ? <text x={locate(mean)} y="174" textAnchor="middle">{ticks(mean)}</text> : <>
        <text x={left} y="174">{ticks(outcomes[0])}</text>
        <text x={right} y="174" textAnchor="end">{ticks(outcomes.at(-1))}</text>
      </>}
      {confidence && <>
        <text className="outcome-reference outcome-lower-label" x={locate(low)} y="190" textAnchor={anchor(locate(low))}>Lower {format(low)}</text>
        <text className="outcome-reference outcome-upper-label" x={locate(high)} y="206" textAnchor={anchor(locate(high))}>Upper {format(high)}</text>
      </>}
      {!confidence && target !== null &&
        <text className="outcome-reference" x={targetInRange ? locate(target) : target < outcomes[0] ? left : right}
          y="197" textAnchor={targetInRange ? anchor(locate(target)) : target < outcomes[0] ? 'start' : 'end'}>
          Target {format(target)}{!targetInRange && (target < outcomes[0] ? ' · below range' : ' · above range')}
        </text>}
    </svg>
    <div className="outcome-color-key"><span>Below expected</span><span>At or above expected</span></div>
  </figure>;
}
