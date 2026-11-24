export const keyOf = (ref) => ref && JSON.stringify([ref.sheet, ref.cell]);
export class AnalysisEvaluationError extends Error {}
export const addressOf = (ref) => ref ? ref.sheet + '!' + ref.cell : 'Choose a cell';
const columns = (refs) => refs.map(({ cell }) => cell.match(/^[A-Z]+/)[0]);

export function suggestMappings(discovery) {
  const ref = (cell) => cell ? { sheet: discovery.sheet, cell } : null;
  const output = (item) => ({ cells: item.cells.map(ref), label: ref(item.labelCell), reason: item.reason });
  const objective = discovery.objective.map(output)[0] ?? { cells: [], label: null };
  const slots = columns(objective.cells);
  const inputs = discovery.decisions.map((item) => ({ input: ref(item.cell), label: ref(item.labelCell), reason: item.reason }));
  const alternatives = (slots.length ? slots : ['']).map((slot, index) => ({
    name: null,
    sources: Object.fromEntries(inputs.filter(({ input }) => columns([input])[0] === slot || !slot)
      .map(({ input }) => [keyOf(input), input])),
    slot: index,
  }));
  return {
    variables: discovery.variables.map((item) => ({ input: ref(item.cell), label: ref(item.labelCell), reason: item.reason })),
    scenarios: discovery.scenarios.map((item) => ({ name: item.nameCell ?? null,
      sources: Object.fromEntries(discovery.variables.flatMap(({ cell }) => item.valueCells?.[cell]
        ? [[keyOf(ref(cell)), item.valueCells[cell]]] : [])), reason: item.reason })),
    inputs, alternatives, objective,
    secondary: discovery.secondary.map(output),
    direction: /cost|expense/i.test(discovery.objective[0]?.label ?? '') ? 'min' : 'max',
  };
}

const unique = (items) => new Set(items).size === items.length;

export function createAnalysis(engine, sheets, mapping) {
  const proposed = mapping && !Object.hasOwn(mapping, 'alternatives');
  if (proposed && !mapping.inputs.length) throw Error('Map at least one controllable input for the proposed decision.');
  if (proposed) mapping = { ...mapping, alternatives: [{ name: null, slot: 0,
    sources: Object.fromEntries(mapping.inputs.map(({ input }) => [keyOf(input), input])) }] };
  if (!mapping || !['max', 'min'].includes(mapping.direction) || !mapping.objective || !Array.isArray(mapping.secondary) ||
      !Array.isArray(mapping.variables) || !Array.isArray(mapping.inputs) || !Array.isArray(mapping.scenarios) ||
      !Array.isArray(mapping.alternatives) || !mapping.scenarios.length || !mapping.alternatives.length ||
      !mapping.variables.length || mapping.variables.length > 12 || mapping.inputs.length > 12 ||
      mapping.scenarios.length > 20 || mapping.alternatives.length > 10 || mapping.secondary.length > 5) {
    throw Error('Map at least one variable, scenario, decision alternative, and primary output within the workspace limits.');
  }
  const baseline = engine.run();
  const metadata = (ref) => ref && typeof ref.sheet === 'string' && /^[A-Z]{1,3}[1-9]\d{0,6}$/.test(ref.cell)
    ? sheets.find(({ name }) => name === ref.sheet)?.cells[ref.cell] : undefined;
  const requireCell = (ref) => {
    if (!metadata(ref)) throw Error('Select a workbook cell: ' + addressOf(ref) + '.');
  };
  const label = (ref, fallback) => {
    if (!ref) return fallback;
    requireCell(ref);
    const text = baseline.get(ref);
    if (typeof text !== 'string' || !text.trim()) throw Error('Select a nonempty text label: ' + addressOf(ref) + '.');
    return text;
  };
  const value = (ref) => {
    requireCell(ref);
    const number = baseline.get(ref);
    if (!Number.isFinite(number)) throw Error('Select a calculated or constant numerical value: ' + addressOf(ref) + '.');
    return number;
  };
  const toInput = (item, indicatorsAllowed) => {
    value(item.input);
    const indicator = metadata(item.input).formula !== undefined;
    if (indicator && !indicatorsAllowed) throw Error('Decision inputs must be controllable cells: ' + addressOf(item.input) + '.');
    return { ...item, title: label(item.label, addressOf(item.input)), indicator, key: keyOf(item.input) };
  };
  const variables = mapping.variables.map((item) => toInput(item, true));
  const inputs = mapping.inputs.map((item) => toInput(item, false));
  if (!unique([...variables, ...inputs].map(({ key }) => key))) throw Error('Each model input must appear only once.');
  const scenarios = mapping.scenarios.map((item, index) => ({
    title: label(item.name, 'Scenario ' + (index + 1)),
    values: Object.fromEntries(variables.filter(({ indicator }) => !indicator).map(({ key }) => [key, value(item.sources[key])])),
  }));
  const alternatives = mapping.alternatives.map((item, index) => {
    if (!Number.isInteger(item.slot) || item.slot < 0 || item.slot > 9) throw Error('Select a valid comparison slot.');
    const sources = Object.entries(item.sources).filter(([, source]) => source);
    if (inputs.length && !sources.length) throw Error('Select an Excel value for the decision alternative.');
    return {
      title: label(item.name, proposed ? 'Proposed decision' : 'Decision ' + (index + 1)), slot: item.slot,
      values: Object.fromEntries(sources.map(([key, ref]) => {
        if (!inputs.some((input) => input.key === key)) throw Error('Decision source has no mapped input.');
        return [key, value(ref)];
      })),
    };
  });
  const measures = [mapping.objective, ...mapping.secondary].map((item) => {
    if (!Array.isArray(item.cells) || !item.cells.length) throw Error('Map at least one economic output cell.');
    const paired = item.paired || item.cells.length > 1;
    if (paired && alternatives.some(({ slot }) => !item.cells[slot])) {
      throw Error('Map one output cell per comparison slot or one shared output cell.');
    }
    for (const ref of paired ? alternatives.map(({ slot }) => item.cells[slot]) : [item.cells[0]]) {
      const result = metadata(ref)?.formula !== undefined ? baseline.get(ref) : undefined;
      if (result === null || (typeof result === 'number' && !Number.isFinite(result))) {
        throw new AnalysisEvaluationError('the formula at ' + addressOf(ref) + ', which has no numerical result at the confirmed inputs.');
      }
      value(ref);
    }
    return { cells: item.cells, paired, title: label(item.label, item.cells.filter(Boolean).map(addressOf).join(' / ')) };
  });
  if (engine.formulaKeys.length * scenarios.length * alternatives.length > 400_000) {
    throw Error('Reduce scenario or alternative count for this workbook calculation workload.');
  }
  const sourceRefs = new Map([...variables, ...inputs].map(({ key, input }) => [key, input]));
  function evaluate(scenarioValues, alternative, trials = null) {
    const override = { ...scenarioValues, ...alternative.values, ...trials };
    const computed = engine.run(Object.entries(override).map(([key, picked]) => ({ ...sourceRefs.get(key), value: picked })));
    const values = measures.map(({ cells, paired }) => {
      const selected = paired ? cells[alternative.slot] : cells[0];
      const result = computed.get(selected);
      if (!Number.isFinite(result)) throw Error('Output is undefined at ' + addressOf(selected) + '.');
      return result;
    });
    return { values, indicators: Object.fromEntries(variables.filter(({ indicator }) => indicator)
      .map(({ key, input }) => [key, computed.get(input)])) };
  }
  const threshold = (values) => mapping.direction === 'max' ? Math.max(...values) : Math.min(...values);
  const rows = scenarios.map((scenario) => {
    let entries;
    try { entries = alternatives.map((alternative) => evaluate(scenario.values, alternative)); }
    catch (error) { throw new AnalysisEvaluationError(scenario.title + ': ' + error.message); }
    const best = threshold(entries.map(({ values }) => values[0]));
    return { scenario, entries, preferred: entries.map(({ values }, index) => Math.abs(values[0] - best) <=
      Math.max(1e-8, Math.abs(best) * 1e-12) ? index : -1).filter((index) => index >= 0) };
  });
  function curves(referenceIndex, decisionComparison = true) {
    const reference = scenarios[referenceIndex];
    if (engine.formulaKeys.length * variables.length * alternatives.length * 65 > 1_500_000) {
      throw Error('Reduce mapped uncertainty variables or alternatives to generate curves for this workbook.');
    }
    return variables.filter(({ indicator }) => !indicator).map((variable) => {
      const values = scenarios.map((row) => row.values[variable.key]);
      const low = Math.min(...values), high = Math.max(...values);
      const points = Array.from({ length: low === high ? 1 : 65 }, (_, i) => low + (high - low) * i / 64)
        .map((x) => ({ x, values: alternatives.map((alternative) =>
          evaluate({ ...reference.values, [variable.key]: x }, alternative).values[0]) }));
      const spread = (values) => Math.max(...values) - Math.min(...values);
      const ranges = alternatives.map((_, index) => spread(points.map((point) => point.values[index])));
      const gaps = alternatives.flatMap((_, i) => alternatives.slice(i + 1).map((_, j) =>
        spread(points.map(({ values }) => values[i] - values[i + j + 1]))));
      const downside = alternatives.map((_, i) => (mapping.direction === 'max' ? Math.min : Math.max)
        (...points.map((point) => point.values[i])));
      return { variable, low, high, points, ranges, downside, score: Math.max(0, ...(decisionComparison ? gaps : ranges)) };
    }).sort((a, b) => b.score - a.score);
  }
  const confirmedInputs = Object.fromEntries(variables.filter(({ indicator }) => !indicator)
    .map(({ key, input }) => [key, value(input)]));
  return { proposed, variables, inputs, scenarios, alternatives, measures, rows, evaluate, curves, confirmedInputs, direction: mapping.direction,
    formulaCount: engine.formulaKeys.length };
}
