export function tornadoEndpoint(fraction, plotWidth, labelWidth, baselineFraction) {
  const anchor = fraction * plotWidth;
  const half = Math.min(plotWidth, labelWidth) / 2;
  const limit = plotWidth - half;
  let center = Math.max(half, Math.min(limit, anchor));
  const line = baselineFraction * plotWidth;
  const clearance = half + 3;
  if (Math.abs(center - line) < clearance) {
    const candidates = [line - clearance, line + clearance].filter((x) => x >= half && x <= limit);
    if (candidates.length) center = candidates.reduce((near, x) => Math.abs(x - anchor) < Math.abs(near - anchor) ? x : near);
  }
  return { anchor, center };
}
