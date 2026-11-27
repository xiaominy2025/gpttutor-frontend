import React, { useId, useMemo } from 'react';
import { histogram, likelihood, outcomeDomain, probabilityTicks } from './result-exploration.js';
import { probabilityDisplay } from './presentation.js';

const exactProbability = new Intl.NumberFormat('en', {style:'percent', maximumFractionDigits:6});

export function OutcomeHistogram({outcomes, mean, low, high, target, mode, coverage, label, decision, format, ticks, draws}) {
  const id = useId();
  const confidence = mode !== 'likelihood';
  const minimum = outcomes[0], maximum = outcomes.at(-1);
  const axis = outcomeDomain(minimum, maximum);
  const reference = confidence || target === null ? mean : target;
  const bins = useMemo(() => histogram(outcomes), [outcomes]);
  const ticksY = probabilityTicks(Math.max(...bins.map(({count}) => 100*count/outcomes.length)));
  const left = 67, right = 435, top = 32, bottom = 150;
  const x = position => left + position * (right-left);
  const y = count => bottom - (bottom-top)*100*count/(outcomes.length*ticksY.at(-1));
  const locate = value => x(axis.position(value));
  const inRange = target !== null && target >= minimum && target <= maximum;
  const probabilities = !confidence && target !== null ? likelihood(outcomes, target) : null;
  const bars = bins.map(({start,end,count}, i) => {
    const startX = x(axis.constant ? .44 : start);
    const width = x(axis.constant ? .56 : end) - startX;
    return <g key={i} data-bin={i} data-count={count} data-probability={count/outcomes.length}>
      <title>{axis.constant ? format(minimum) : format(axis.value(start)) + ' to ' + format(axis.value(end))}
        {' · '}{exactProbability.format(count/outcomes.length)} of outcomes</title>
      <rect x={startX} y={y(count)} width={width} height={bottom-y(count)}/>
    </g>;
  });
  const line = (value, className) => <line className={className} x1={locate(value)} x2={locate(value)} y1={top} y2={bottom}/>;
  const lowerX = locate(low), upperX = locate(high);
  const rangeStart = axis.constant ? locate(minimum) : left;
  const rangeEnd = axis.constant ? locate(maximum) : right;
  const split = inRange ? locate(target) : target < minimum ? rangeStart : rangeEnd;
  const colorSplit = reference < minimum ? left : reference > maximum ? right : locate(reference);
  const coloredBars = <>
    <g className="outcome-below" clipPath={'url(#'+id+'-below)'}>{bars}</g>
    <g className="outcome-above" clipPath={'url(#'+id+'-above)'}>{bars}</g>
  </>;
  const detail = draws.toLocaleString() + ' runs. Each bar shows the share of outcomes in an equal-width bin. Color changes at the reference line; it does not measure shares within a bin.';
  return <figure className="outcome-histogram" data-mode={confidence ? 'confidence' : 'likelihood'}>
    <figcaption>{label} <span className="mapping-info" tabIndex={0} data-tooltip={detail} aria-label={detail}>ⓘ</span></figcaption>
    {decision && <p className="outcome-subtitle">{decision}</p>}
    <svg viewBox="0 0 490 248" role="img" aria-label={label + ' empirical probability histogram'}>
      <defs>
        <clipPath id={id}><rect x={lowerX} y={top} width={Math.max(0,upperX-lowerX)} height={bottom-top}/></clipPath>
        <clipPath id={id+'-below'}><rect x={left} y={top} width={colorSplit-left} height={bottom-top}/></clipPath>
        <clipPath id={id+'-above'}><rect x={colorSplit} y={top} width={right-colorSplit} height={bottom-top}/></clipPath>
      </defs>
      <g className="histogram-bins" opacity={confidence && !axis.constant ? '.32' : '1'}>{coloredBars}</g>
      {confidence && !axis.constant && <g clipPath={'url(#'+id+')'} aria-hidden="true">{coloredBars}</g>}
      <path className="axis" d={`M${left} ${top}V${bottom}H${right}`}/>
      {ticksY.map(tick => {
        const height = bottom-(bottom-top)*tick/ticksY.at(-1);
        return <g key={tick} className="histogram-y-tick"><path className="axis" d={`M${left-4} ${height}h4`}/>
          <text x={left-7} y={height+4} textAnchor="end">{Number(tick.toPrecision(4))}%</text></g>;
      })}
      <text x="15" y="94" textAnchor="middle" transform="rotate(-90 15 94)">Probability (%)</text>
      {confidence && <>{line(low,'outcome-bound')}{high !== low && line(high,'outcome-bound')}</>}
      {line(mean,'outcome-mean')}
      {!confidence && inRange && line(target,'outcome-target')}
      <text className="outcome-reference" x={locate(mean)} y="19" textAnchor="middle">Expected {ticks(mean)}<title>{format(mean)}</title></text>
      {axis.constant ? <text x={locate(mean)} y="171" textAnchor="middle">{ticks(mean)}</text> : <>
        <text x={left} y="171">{ticks(minimum)}</text>
        <text x={right} y="171" textAnchor="end">{ticks(maximum)}</text>
      </>}
      {confidence && <>
        <text className="outcome-reference outcome-lower-label" x={lowerX} y="188" textAnchor="middle">{ticks(low)}<title>Lower {format(low)}</title></text>
        {high !== low && <text className="outcome-reference outcome-upper-label" x={upperX} y={upperX-lowerX < 95 ? 204 : 188}
          textAnchor="middle">{ticks(high)}<title>Upper {format(high)}</title></text>}
        <path className="outcome-bracket" d={`M${lowerX} 212v5H${upperX}v-5`}/>
        <text x={(lowerX+upperX)/2} y="236" textAnchor="middle">{coverage}% central range</text>
      </>}
      {probabilities && <>
        <text className="outcome-reference" x={split}
          y="190" textAnchor={inRange ? 'middle' : target < minimum ? 'start' : 'end'}>
          Target {ticks(target)}{!inRange && (target < minimum ? ' · below range' : ' · above range')}<title>{format(target)}</title>
        </text>
        {axis.constant ? <circle className={minimum < target ? 'outcome-below' : 'outcome-above'} cx={split} cy="204" r="3"/> :
          <g className="outcome-range-bar">
            <rect className="outcome-below" x={rangeStart} y="201" height="5" width={split-rangeStart}/>
            <rect className="outcome-above" x={split} y="201" height="5" width={rangeEnd-split}/>
          </g>}
        <text x={axis.constant ? split-84 : (rangeStart+split)/2} y="228" textAnchor="middle">
          <tspan className="outcome-probability-below">{probabilityDisplay(probabilities.below)}</tspan> below
          <title>{exactProbability.format(probabilities.below)} below target</title></text>
        <text x={axis.constant ? split+84 : (split+rangeEnd)/2} y="228" textAnchor="middle">
          <tspan className="outcome-probability-above">{probabilityDisplay(probabilities.atOrAbove)}</tspan> at or above
          <title>{exactProbability.format(probabilities.atOrAbove)} at or above target</title></text>
      </>}
    </svg>
  </figure>;
}
