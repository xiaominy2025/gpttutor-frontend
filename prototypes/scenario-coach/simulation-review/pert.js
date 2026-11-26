// Marsaglia–Tsang gamma draws. Beta-PERT shapes are at least one.
function gamma(shape, random) {
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  while (true) {
    const x = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    const root = 1 + c * x;
    if (root <= 0) continue;
    const v = root ** 3;
    const u = random();
    if (u < 1 - .0331 * x ** 4 || Math.log(u) < .5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export function createPertSampler({ minimum, mode, maximum }, random) {
  const width = maximum - minimum;
  const fraction = (mode - minimum) / width;
  const alpha = 1 + 4 * fraction;
  const beta = 1 + 4 * (1 - fraction);
  return () => {
    const x = gamma(alpha, random);
    const y = gamma(beta, random);
    return minimum + width * (x / (x + y));
  };
}
