export const incrementalProfit = (title) => /\b(?:incremental profit|profit change|change in profit)\b/i.test(title);

export function scenarioRange(scenarios, key) {
  const values = scenarios.map(({ values }) => values[key]);
  return [Math.min(...values), Math.max(...values)];
}

export function sensitivitySampler(analysis, decisionOverrides) {
  const variables = analysis.variables.filter(({ indicator }) => !indicator);
  const cache = new Map();
  const sampleLimit = 1_500_000;
  const evaluate = (assumptions) => analysis.evaluate(assumptions, analysis.alternatives[0], decisionOverrides).values[0];
  const sample = (variable, baseline) => {
    const { key } = variable;
    const signature = JSON.stringify(variables.filter((item) => item.key !== key).map((item) => baseline[item.key]));
    if (cache.get(key)?.signature === signature) return cache.get(key).curve;
    const [low, high] = scenarioRange(analysis.scenarios, key);
    const references = analysis.scenarios.map(({ title, values }, i) => ({ title, i, x: values[key] }));
    const grid = Array.from({ length: low === high ? 1 : 65 }, (_, i) => low + (high - low) * i / 64);
    if ((analysis.formulaCount ?? 0) * (grid.length + references.length) > sampleLimit) {
      throw Error('This workbook exceeds the local sensitivity sampling limit.');
    }
    const confirmed = analysis.confirmedInputs?.[key];
    const points = [...new Set([...grid, ...references.map(({ x }) => x), ...(confirmed >= low && confirmed <= high ? [confirmed] : [])])].sort((a, b) => a - b)
      .map((x) => ({ x, y: evaluate({ ...baseline, [key]: x }) }));
    const values = points.map(({ y }) => y);
    const min = Math.min(...values), max = Math.max(...values);
    const referenceOutcome = Number.isFinite(confirmed) ?
      (points.find(({ x }) => x === confirmed)?.y ?? evaluate({ ...baseline, [key]: confirmed })) : undefined;
    const curve = { variable, points, min, max, spread: max - min, referenceOutcome,
      references: references.map((point) => ({ ...point, y: points.find(({ x }) => x === point.x).y })) };
    cache.set(key, { signature, curve });
    return curve;
  };
  function rank(baseline) {
    if ((analysis.formulaCount ?? 0) * variables.length * (65 + analysis.scenarios.length) > sampleLimit) {
      throw Error('Reduce the number of mapped variables to calculate all sensitivity impacts.');
    }
    return variables.map((variable) => sample(variable, baseline)).sort((a, b) => b.spread - a.spread);
  }
  return { variables, sample, rank };
}

export function staticSensitivity(analysis) {
  const sampler = sensitivitySampler(analysis);
  try {
    const baseline = analysis.evaluate(analysis.confirmedInputs, analysis.alternatives[0]).values[0];
    return { baseline, curves: sampler.rank(analysis.confirmedInputs), variables: sampler.variables };
  } catch (error) {
    return { error: error.message, variables: sampler.variables };
  }
}
