import React from 'react';
import { displayParameter, distributionNames, parameterFields, resolvedDistribution } from './distributions.js';

export function curveProfile(kind, p) {
  const normal = kind === 'normal';
  const spread = normal ? p.standardDeviation : p.maximum - p.minimum;
  const peak = normal ? .5 : kind === 'uniform' ? .5 : (p.mode - p.minimum) / spread;
  const density = x => {
    if (normal) return Math.exp(-.5 * ((x - .5) * 8) ** 2);
    if (kind === 'uniform') return 1;
    if (kind === 'triangular') return x === peak ? 1 : x < peak ? x / peak : (1 - x) / (1 - peak);
    const factor = (value, mode) => mode === 0 ? 1 : (value / mode) ** (4 * mode);
    return factor(x, peak) * factor(1 - x, 1 - peak);
  };
  return {peak, density};
}

export function chartDistribution(distribution, resolve) {
  try { return {distribution:resolvedDistribution(distribution, resolve)}; }
  catch (error) {
    const missing = parameterFields[distribution.kind].find(([key]) =>
      !Number.isFinite(distribution.sources?.[key] ? resolve(distribution.sources[key]) : distribution.parameters[key]));
    return {message:missing ? 'Enter or map ' + missing[1].toLowerCase() + ' to preview the curve.' : error.message};
  }
}

export default function DistributionCurve({ distribution: {kind, parameters:p}, units }) {
  const {peak, density} = curveProfile(kind, p);
  const normal = kind === 'normal';
  const uniform = kind === 'uniform';
  const format = v => displayParameter(v, units);
  const sd = units === 'percent' ? format(p.standardDeviation).replace('%', '') +
    (p.standardDeviation === .01 ? ' percentage point' : ' percentage points') : format(p.standardDeviation);
  const markers = normal ? [[.5, 'Mean', format(p.mean)]] : [
    [0, 'Min', format(p.minimum)], ...(!uniform ? [[peak, 'Most likely', format(p.mode)]] : []), [1, 'Max', format(p.maximum)],
  ];
  const at = x => 24 + 276 * x;
  const base = 62;
  const samples = [...Array.from({length:81}, (_, i) => i / 80), peak].sort((a,b) => a-b);
  const points = samples.map(x => at(x) + ',' + (base - 49 * density(x))).join(' ');
  return <svg className="simulation-density" viewBox="0 0 324 122" role="img" aria-label={distributionNames[kind] +
    ' theoretical probability density. ' + markers.map(([,name,val]) => name + ' ' + val).join(', ') +
    (normal ? ', standard deviation ' + sd + '. Display spans four standard deviations on either side.' : '')}>
    <path className="density-base" d="M24 62H300"/>
    <polygon className="density-area" points={at(0)+',62 '+points+' '+at(1)+',62'}/>
    <polyline className="density-curve" points={points}/>
    {markers.map(([x, title, value]) => {
      const labelY = title === 'Most likely' ? 101 : 78;
      const textAnchor = x < .2 ? 'start' : x > .8 ? 'end' : 'middle';
      return <g key={title}>
        <path className="density-marker" d={`M${at(x)} ${base-49*density(x)}V${labelY-9}`}/>
        <text x={at(x)} y={labelY} textAnchor={textAnchor}>{title}<tspan x={at(x)} dy="13">{value}</tspan></text>
      </g>;
    })}
    {normal && <g>
      <path className="density-marker" d={`M${at(.5)} 98v5h${276/8}v-5`}/>
      <text x={at(.5625)} y="116" textAnchor="middle">SD · {sd}</text>
    </g>}
  </svg>;
}
