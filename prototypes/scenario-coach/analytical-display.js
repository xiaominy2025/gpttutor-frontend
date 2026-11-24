const currency = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY' };

function units(format) {
  const symbol = format.replace(/\[\$-[^\]]+\]/g, '').match(/[$€£¥]/)?.[0] ?? '';
  const percentage = format.split(';')[0].replace(/"[^"]*"|\[[^\]]*\]/g, '').includes('%');
  const suffix = !percentage && !symbol ? format.split(';')[0].match(/"\s*([\p{L}][\p{L} ]*)"\s*$/u)?.[1] : '';
  return { symbol: currency[symbol] ? symbol : '', percentage, suffix: suffix ? ' ' + suffix.trim() : '' };
}

export function compactValue(value, format = '') {
  const { symbol, percentage, suffix } = units(format);
  const magnitude = Math.abs(value) * (percentage ? 100 : 1);
  const divisor = percentage ? 1 : magnitude >= 999_950 ? 1_000_000 : magnitude >= 1000 ? 1000 : 1;
  const scaled = magnitude / divisor;
  const decimals = scaled > 0 && scaled < .05 ? Math.min(10, Math.ceil(-Math.log10(scaled)) + 1) : 1;
  const display = scaled > 0 && scaled < 1e-9 ? scaled.toExponential(1) :
    scaled.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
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

export function referenceSegments(points, boundary) {
  return points.slice(1).flatMap((end, i) => {
    const start = points[i];
    if (!Number.isFinite(boundary) || !((start.y < boundary && end.y > boundary) || (start.y > boundary && end.y < boundary))) return [[start, end]];
    const middle = { x: start.x + (end.x - start.x) * (boundary - start.y) / (end.y - start.y), y: boundary };
    return [[start, middle], [middle, end]];
  });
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
