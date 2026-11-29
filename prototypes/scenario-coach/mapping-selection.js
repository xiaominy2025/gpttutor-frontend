export function rect(items, rowOf, colOf) {
  if (!items.length) throw Error('Select mapping cells first.');
  const rows = items.map(rowOf), cols = items.map(colOf);
  const top = Math.min(...rows), left = Math.min(...cols);
  const height = Math.max(...rows) - top + 1, width = Math.max(...cols) - left + 1;
  if (height * width !== items.length || new Set(items.map((item) => rowOf(item) + ':' + colOf(item))).size !== items.length) {
    throw Error('Select a contiguous rectangle with no missing cells.');
  }
  return { height, width, sorted: [...items].sort((a, b) => rowOf(a) - rowOf(b) || colOf(a) - colOf(b)) };
}

export function matchMappingCells(targets, refs, { ordered = false } = {}) {
  if (targets.length !== refs.length) throw Error('Select the same number of mapping cells and Excel cells.');
  if (new Set(targets.map(({ table }) => table)).size !== 1 || (!ordered && new Set(refs.map(({ sheet }) => sheet)).size !== 1)) {
    throw Error('Use one configuration table and one Excel worksheet for each batch.');
  }
  const ids = new Set(targets.map(({ id }) => id));
  if (new Set(targets.map(({ type }) => type)).size !== 1 && !targets.every(({ pairing }) => pairing && ids.has(pairing.id))) {
    throw Error('Select one type of mapping per batch, or complete related pairs.');
  }
  if (ordered) {
    if (targets.some(target => target.heading)) throw Error('Use a single worksheet range for an entire scenario column.');
    if (new Set(refs.map(({ sheet, cell }) => JSON.stringify([sheet, cell]))).size !== refs.length) {
      throw Error('Select distinct Excel cells for each mapping.');
    }
    return targets.map((target, i) => ({ target, ref: refs[i] }));
  }
  const coords = (ref) => {
    const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(ref.cell);
    return [Number(row), [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0)];
  };
  const dest = rect(targets, (item) => item.row, (item) => item.col);
  const source = rect(refs, (item) => coords(item)[0], (item) => coords(item)[1]);
  if (dest.height !== source.height || dest.width !== source.width) throw Error('The Excel range must have the same shape as the mapping selection.');
  return dest.sorted.map((target, i) => ({ target, ref: source.sorted[i] }));
}
