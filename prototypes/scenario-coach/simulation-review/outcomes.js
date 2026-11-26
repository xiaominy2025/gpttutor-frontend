export function percentile(sorted, probability) {
  const index = probability * (sorted.length - 1);
  const lower = Math.floor(index);
  const fraction = index - lower;
  return (1 - fraction) * sorted[lower] + fraction * sorted[Math.ceil(index)];
}

export function expectedOutcome(sorted) {
  const scale = Math.max(Math.abs(sorted[0]), Math.abs(sorted.at(-1)));
  if (!scale) return 0;
  const mean = sorted.reduce((sum, value) => sum + value / scale, 0) / sorted.length;
  return Math.max(-1, Math.min(1, mean)) * scale;
}

export function summarize(sorted, coverage, target, direction) {
  const tail = (1 - coverage / 100) / 2;
  let low = 0, high = sorted.length;
  if (target !== null) {
    // Find the first qualifying value for maximization or the first failing value for minimization.
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (sorted[middle] < target || (direction === 'min' && sorted[middle] === target)) low = middle + 1;
      else high = middle;
    }
  }
  return {
    low: percentile(sorted, tail),
    high: percentile(sorted, 1 - tail),
    probability: target === null ? null : (direction === 'min' ? low : sorted.length - low) / sorted.length,
  };
}
