const currency = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY' };

function units(format) {
  const symbol = format.replace(/\[\$-[^\]]+\]/g, '').match(/[$€£¥]/)?.[0] ?? '';
  const percentage = format.split(';')[0].replace(/"[^"]*"|\[[^\]]*\]/g, '').includes('%');
  const suffix = !percentage && !symbol ? format.split(';')[0].match(/"\s*([\p{L}][\p{L} ]*)"\s*$/u)?.[1] : '';
  return { symbol: currency[symbol] ? symbol : '', percentage, suffix: suffix ? ' ' + suffix.trim() : '' };
}

export function compactValue(value, format = '', decisionType) {
  const { symbol, percentage, suffix } = units(format);
  if (symbol && value === 0) return symbol + "0";
  const magnitude = Math.abs(value) * (percentage ? 100 : 1);
  const divisor = percentage || decisionType === 'integer' && !symbol ? 1 :
    magnitude >= 999_500 ? 1_000_000 : magnitude >= 999.95 ? 1000 : 1;
  const scaled = magnitude / divisor;
  const decimals = divisor === 1000 || decisionType === 'integer' && divisor === 1 && !percentage ? 0 :
    scaled > 0 && scaled < .05 ? Math.min(10, Math.ceil(-Math.log10(scaled)) + 1) : 1;
  const continuous = decisionType === 'continuous' && divisor === 1 && !percentage;
  const display = scaled > 0 && scaled < 1e-9 ? scaled.toExponential(1) :
    scaled.toLocaleString('en-US', { minimumFractionDigits: continuous ? 0 : decimals,
      maximumFractionDigits: continuous ? Math.max(6, decimals) : decimals });
  return (value < 0 ? '−' : '') + symbol + display + (percentage ? '%' : divisor === 1000 ? 'K' : divisor > 1 ? 'M' : '') + suffix;
}

export function exactValue(value, format = '') {
  const { symbol, percentage, suffix } = units(format);
  return (value < 0 ? '−' : '') + symbol +
    (percentage ? Number((Math.abs(value) * 100).toPrecision(15)) + '% (Excel value ' + value + ')' : Math.abs(value) + suffix);
}

export function performanceDirection(title, direction) {
  if (!['min', 'max'].includes(direction)) return null;
  if (/\b(?:profit|net present value)\b/i.test(title)) return direction;
  return direction === 'min' && /\b(?:cost|expense)\b/i.test(title) ? direction : null;
}

export function matchReferenceScenario(scenarios, confirmed) {
  const entries = Object.entries(confirmed);
  const matches = scenarios.flatMap(({ values }, index) => entries.length &&
    entries.every(([key, value]) => values[key] === value) ? [index] : []);
  return matches.length === 1 ? matches[0] : null;
}

export function performanceColor(value, reference, direction, lower, higher, neutral) {
  if (!direction || !Number.isFinite(reference) || value === reference) return neutral;
  return (direction === 'max' ? value > reference : value < reference) ? higher : lower;
}

export function scenarioCurveRegions(analysis, curve, direction, reference) {
  if (!direction || reference === null || analysis.rows.length < 3) return null;
  const ordered = analysis.rows.map(({ entries }, index) => ({ outcome: entries[0].values[0], index }))
    .sort((a, b) => (direction === 'max' ? 1 : -1) * (a.outcome - b.outcome));
  const tolerance = (values) => Math.max(1e-8, Math.max(...values.map(Math.abs)) * 1e-12);
  const outcomes = ordered.map(({ outcome }) => outcome);
  const middle = ordered.findIndex(({ index }) => index === reference);
  const eps = tolerance(outcomes);
  if (middle <= 0 || middle >= ordered.length - 1 ||
    Math.abs(outcomes[0] - outcomes[1]) <= eps || Math.abs(outcomes.at(-1) - outcomes.at(-2)) <= eps ||
    Math.abs(outcomes[middle] - outcomes[0]) <= eps || Math.abs(outcomes[middle] - outcomes.at(-1)) <= eps) return null;
  const [worst, best] = [ordered[0], ordered.at(-1)].map(({ index }) => curve.references[index].x);
  const x = curve.references[reference].x;
  if (!(x > Math.min(worst, best) && x < Math.max(worst, best))) return null;
  const ys = curve.points.map(({ y }) => y);
  const curveTolerance = tolerance(ys);
  const sign = Math.sign(best - worst) * (direction === 'max' ? 1 : -1);
  if (Math.abs(ys.at(-1) - ys[0]) <= curveTolerance ||
    ys.some((y, i) => i > 0 && (y - ys[i - 1]) * sign < -curveTolerance)) return null;
  return { worst, best, reference: x };
}

export function scenarioCurveColor(x, regions) {
  if (!regions || x < Math.min(regions.worst, regions.best) || x > Math.max(regions.worst, regions.best)) return '#537D90';
  return (x - regions.reference) * (regions.best - regions.worst) >= 0 ? '#68A88F' : '#D58E8E';
}

export function zeroCrossings(points) {
  const crossings = [];
  let lastNonzero = null;
  for (const [i, point] of points.entries()) {
    if (!point.y) continue;
    if (lastNonzero !== null) {
      const prior = points[lastNonzero];
      if (Math.sign(prior.y) !== Math.sign(point.y)) {
        if (i === lastNonzero + 1) crossings.push(prior.x + (point.x - prior.x) * -prior.y / (point.y - prior.y));
        else if (i === lastNonzero + 2) crossings.push(points[i - 1].x);
      }
    }
    lastNonzero = i;
  }
  return crossings;
}
