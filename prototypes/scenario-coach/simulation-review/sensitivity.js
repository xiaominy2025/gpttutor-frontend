export function averageRanks(values) {
  const indices = Array.from(values.keys()).sort((a, b) => values[a] - values[b]);
  const ranks = new Float64Array(values.length);
  for (let start = 0; start < indices.length;) {
    let end = start + 1;
    while (end < indices.length && values[indices[end]] === values[indices[start]]) end++;
    const rank = (start + end - 1) / 2;
    for (let i = start; i < end; i++) ranks[indices[i]] = rank;
    start = end;
  }
  return ranks;
}

export function rankAssociation(x, y) {
  const center = (x.length - 1) / 2;
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < x.length; i++) {
    const a = x[i] - center, b = y[i] - center;
    xx += a * a;
    yy += b * b;
    xy += a * b;
  }
  return xx && yy ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))) : null;
}

export function addSensitivity(result, samples) {
  const inputs = samples.map(averageRanks);
  for (const series of result.series) {
    const outcome = averageRanks(series.outcomes);
    series.sensitivity = inputs.map(input => rankAssociation(input, outcome));
  }
}
