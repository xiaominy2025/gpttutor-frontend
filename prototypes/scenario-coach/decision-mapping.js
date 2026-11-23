const key = ({ sheet, cell }) => JSON.stringify([sheet, cell]);
const column = ({ cell }) => cell.match(/^[A-Z]+/)[0];

// Some workbooks implement one decision in separate calculation columns.
export function decisionRows(mapping, resolve) {
  const rows = [];
  for (const [index, input] of mapping.inputs.entries()) {
    const name = typeof resolve(input.label) === 'string' ? resolve(input.label).trim().toLowerCase() : '';
    const used = mapping.alternatives.flatMap((alt, index) => alt.sources[key(input.input)] ? [index] : []);
    const inputColumn = column(input.input);
    const parallel = mapping.objective.cells.length > 1 && mapping.objective.cells.some((ref) =>
      ref?.sheet === input.input.sheet && column(ref) === inputColumn);
    const existing = parallel && name && rows.find((row) => row.parallel && row.name === name &&
      row.sheet === input.input.sheet && !row.columns.includes(inputColumn) && used.every((i) => !row.used.includes(i)));
    if (existing) {
      existing.indices.push(index);
      existing.used.push(...used);
      existing.columns.push(inputColumn);
    } else rows.push({ name, sheet: input.input.sheet, indices: [index], used, parallel, columns: [inputColumn] });
  }
  return rows;
}

function changeMeasures(mapping, transform) {
  return { objective: transform(mapping.objective), secondary: mapping.secondary.map(transform) };
}

export function addAlternative(mapping) {
  const paired = [mapping.objective, ...mapping.secondary].some(({ cells, paired }) => paired || cells.length > 1);
  const slot = paired ? Math.max(-1, ...mapping.alternatives.map((item) => item.slot)) + 1 : 0;
  return { ...mapping, alternatives: [...mapping.alternatives, { name: null, slot, sources: {} }] };
}

export function removeAlternative(mapping, index) {
  const slot = mapping.alternatives[index].slot;
  let alternatives = mapping.alternatives.filter((_, i) => i !== index);
  if (alternatives.some((item) => item.slot === slot)) return { ...mapping, alternatives };
  alternatives = alternatives.map((item) => item.slot > slot ? { ...item, slot: item.slot - 1 } : item);
  return { ...mapping, alternatives, ...changeMeasures(mapping, (measure) => !measure.paired && measure.cells.length <= 1 ? measure :
    { ...measure, paired: true, cells: measure.cells.filter((_, i) => i !== slot) }) };
}
