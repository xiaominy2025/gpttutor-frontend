import { scenarioRange, sensitivitySampler } from './current-sensitivity.js';

const numeric = (value, ref) => Number.isFinite(value) ? { value, ref } : undefined;

function assumptions(title, variables, values) {
  return [[title], ['Uncertainty', 'Value'], ...variables.map(item => [item.title, numeric(values[item.key], item.input)])];
}

export function analyticalWorksheets({ analysis, baseline, live, staticResult, variable, decisions, critical }) {
  if (!analysis) return [];
  const original = analysis.alternatives[0];
  const variables = analysis.variables.filter(item => !item.indicator);
  const indicators = analysis.variables.filter(item => item.indicator);
  const measures = analysis.measures;
  const outputRef = item => item.cells[item.paired ? original.slot : 0];
  const output = (entry, i) => numeric(entry.values[i], outputRef(measures[i]));
  const scenarioRows = [
    ['Complete scenarios', original.title],
    ['Scenario', ...variables.map(item => item.title), ...analysis.inputs.map(item => item.title),
      ...measures.map(item => item.title), ...indicators.map(item => item.title)],
    ...analysis.rows.map(({ scenario, entries: [entry] }) => [
      scenario.title, ...variables.map(item => numeric(scenario.values[item.key], item.input)),
      ...analysis.inputs.map(item => numeric(original.values[item.key], item.input)),
      ...measures.map((_, i) => output(entry, i)),
      ...indicators.map(item => numeric(entry.indicators[item.key], item.input)),
    ]),
  ];
  if (live) scenarioRows.push([], ...assumptions('Current What-If trial inputs', variables, baseline),
    [], ['Current What-If trial results'], ['Economic measure', 'Value'],
    ...measures.map((item, i) => [item.title, output(live, i)]),
    ...indicators.map(item => [item.title, numeric(live.indicators[item.key], item.input)]));
  const sheets = [['Scenario Results', scenarioRows]];
  const primary = outputRef(measures[0]);
  const curves = staticResult?.curves ?? [];
  const sensitivity = [];
  if (curves.length) sensitivity.push(['Tornado Chart', measures[0].title],
    ['Other uncertainties held at confirmed baseline values'],
    [], ...assumptions('Confirmed baseline assumptions', variables, analysis.confirmedInputs),
    ['Confirmed baseline outcome', numeric(staticResult.baseline, primary)],
    [], ['Rank', 'Uncertainty', 'Input low', 'Input high', 'Minimum output', 'Maximum output', 'Output spread'],
    ...curves.map((curve, i) => {
      const [low, high] = scenarioRange(analysis.scenarios, curve.variable.key);
      return [i + 1, curve.variable.title, numeric(low, curve.variable.input), numeric(high, curve.variable.input),
        numeric(curve.min, primary), numeric(curve.max, primary), numeric(curve.spread, primary)];
    }));
  if (variable && live) {
    try {
      const curve = sensitivitySampler(analysis).sample(variable, baseline);
      sensitivity.push([], ['Current sensitivity curve', measures[0].title], ['Varied uncertainty', variable.title],
        ...assumptions('Other uncertainties held at current What-If values', variables.filter(item => item.key !== variable.key), baseline),
        [], ['Sampled input', 'Evaluated output'],
        ...curve.points.map(({ x, y }) => [numeric(x, variable.input), numeric(y, primary)]));
    } catch { /* The current curve is unavailable; retain valid baseline results. */ }
  }
  if (sensitivity.length) sheets.push(['Sensitivity Analysis', sensitivity]);

  const overrides = Object.fromEntries(analysis.inputs.flatMap(({ key }) => {
    const value = decisions[key]?.value;
    return Number.isFinite(value) && value !== original.values[key] ? [[key, value]] : [];
  }));
  if (critical && Object.keys(overrides).length) {
    try {
      const compared = analysis.rows.map(row => analysis.evaluate(row.scenario.values, original, overrides));
      const alternative = sensitivitySampler(analysis, overrides).sample(critical.variable, analysis.confirmedInputs);
      const alternatePoints = new Map(alternative.points.map(point => [point.x, point.y]));
      sheets.push(['De-risking Analysis', [
        ['Current evaluated alternative'], ['Decision variable', 'Original value', 'Alternative value'],
        ...analysis.inputs.map(item => [item.title, numeric(original.values[item.key], item.input),
          numeric(overrides[item.key] ?? original.values[item.key], item.input)]),
        [], ['Complete scenario', 'Economic measure', 'Original outcome', 'Alternative outcome'],
        ...analysis.rows.flatMap((row, i) => measures.map((item, j) =>
          [row.scenario.title, item.title, output(row.entries[0], j), output(compared[i], j)])),
        [], ['Sensitivity Curve Comparison', measures[0].title], ['Varied uncertainty', critical.variable.title],
        ...assumptions('Other uncertainties held at confirmed baseline values',
          variables.filter(item => item.key !== critical.variable.key), analysis.confirmedInputs),
        [], ['Sampled input', 'Original output', 'Alternative output'],
        ...critical.points.map(({ x, y }) => [numeric(x, critical.variable.input), numeric(y, primary),
          numeric(alternatePoints.get(x), primary)]),
      ]]);
    } catch { /* An invalid alternative never contributes a partial comparison. */ }
  }
  return sheets;
}
