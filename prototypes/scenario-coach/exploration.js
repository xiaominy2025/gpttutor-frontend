import { calculate, equivalent, variables } from './model.js';

export function scenarioRange(scenarios, cell) {
  const values = scenarios.map((scenario) => scenario[cell]);
  return [Math.min(...values), Math.max(...values)];
}

export function explore(settings) {
  const reference = settings.scenarios[settings.reference];
  const objective = settings.objective;
  const assess = (cell, x) => {
    const values = calculate({ ...reference, [cell]: x }, settings.alternatives, settings.modelEdits);
    return [values['C' + objective], values['D' + objective]];
  };
  const cells = settings.confirmedSetup?.variables.map(({ cell }) => cell) ?? Object.keys(variables);
  return cells.map((cell) => {
    const [low, high] = scenarioRange(settings.scenarios, cell);
    const nodes = new Set(Array.from({ length: 65 }, (_, index) => low + (high - low) * index / 64));
    const edited = settings.modelEdits && Object.keys(settings.modelEdits).length;
    if (!edited && cell === 'B8') {
      for (const decision of Object.values(settings.alternatives)) {
        const boundary = decision / 70;
        if (low < boundary && boundary < high) nodes.add(boundary);
      }
    }
    const points = [...nodes].sort((a, b) => a - b).map((x) => ({ x, values: assess(cell, x) }));
    const gap = (values) => equivalent(...values) ? 0 : values[0] - values[1];
    const span = (values) => Math.max(...values) - Math.min(...values);
    const impact = [0, 1].map((index) => span(points.map((point) => point.values[index])));
    const downside = [0, 1].map((index) => (settings.direction === 'max' ? Math.min : Math.max)
      (...points.map((point) => point.values[index])));
    const crossovers = [];
    // Unedited demand, price and variable-cost paths are piecewise affine. Fixed cost can be quadratic.
    // Display only bracketed, verified sign changes for continuous baseline calculations.
    if (!edited) {
      let previous;
      for (const point of points) {
        const diff = gap(point.values);
        if (!diff) continue;
        if (previous && Math.sign(previous.diff) !== Math.sign(diff)) {
          let a = previous.x, b = point.x;
          for (let n = 0; n < 48; n++) {
            const middle = (a + b) / 2;
            const mid = gap(assess(cell, middle));
            if (!mid) { a = b = middle; break; }
            if (Math.sign(mid) === Math.sign(previous.diff)) a = middle;
            else b = middle;
          }
          const root = (a + b) / 2;
          if (equivalent(...assess(cell, root))) crossovers.push(root);
        }
        previous = { x: point.x, diff };
      }
    }
    return { cell, low, high, points, impact, downside, crossovers, gapImpact: span(points.map((point) => gap(point.values))) };
  });
}
