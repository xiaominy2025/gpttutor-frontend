import { dependencyCounts } from './discovery.js';
import { keyOf } from './mapped-analysis.js';

function coords(cell) {
  const [, letters, number] = /^([A-Z]+)(\d+)$/.exec(cell);
  return [Number(number), [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0)];
}

export function relatedCells(sheets, ref, role, group, resolve) {
  const sheet = sheets.find(({ name }) => name === ref.sheet);
  if (!sheet) return [];
  const dependencies = dependencyCounts(sheets, sheet);
  const [row, col] = coords(ref.cell);
  const input = (cell, data) => Number.isFinite(resolve({ sheet: sheet.name, cell })) &&
    (group === 'outputs' ? data.formula !== undefined : data.formula === undefined && dependencies.has(cell));
  const label = (cell, data) => {
    const value = resolve({ sheet: sheet.name, cell });
    return data.formula === undefined && typeof value === 'string' && /[\p{L}]/u.test(value);
  };
  if (role !== 'label' && !input(ref.cell, sheet.cells[ref.cell] ?? {})) return [];
  const candidates = [];
  for (const [dr, dc] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    for (let distance = 1; distance <= 3; distance++) {
      const match = Object.entries(sheet.cells).find(([cell]) => {
        const [r, c] = coords(cell);
        return r === row + dr * distance && c === col + dc * distance;
      });
      if (!match) continue;
      const [cell, data] = match;
      if ((role === 'label' ? input : label)(cell, data)) {
        candidates.push({ sheet: sheet.name, cell, distance, sameRow: dr === 0 });
        if (group === 'outputs' && role === 'label' && dr === 0) continue;
        break;
      }
      if (group === 'outputs' && role !== 'label' && dr === 0 && Number.isFinite(resolve({ sheet: sheet.name, cell }))) continue;
      if (resolve({ sheet: sheet.name, cell }) != null && resolve({ sheet: sheet.name, cell }) !== '') break;
    }
  }
  const aligned = group !== 'inputs' && candidates.some(({ sameRow }) => sameRow)
    ? candidates.filter(({ sameRow }) => sameRow) : candidates;
  const nearest = Math.min(...aligned.map(({ distance }) => distance));
  const nearby = group === 'outputs' && role === 'label' ? aligned : aligned.filter(({ distance }) => distance === nearest);
  return nearby.map(({ cell }) => ({ sheet: sheet.name, cell }));
}

export function planRelatedMappings(assignments, mapping, sheets, resolve) {
  const explicit = new Set(assignments.map(({ target }) => target.id));
  const review = new Set();
  const cleared = new Set(explicit);
  const suggestions = [];
  for (const { target, ref } of assignments) {
    const pair = target.pairing;
    if (!pair) continue;
    const { id, group, index, role, patch } = pair;
    if (explicit.has(id)) { cleared.add(id); continue; }
    const item = group === 'outputs' ? [mapping.objective, ...mapping.secondary][index] : mapping[group][index];
    const current = role !== 'label' ? item?.label : group === 'outputs' ? item?.cells[0] : item?.input;
    const candidates = ref ? relatedCells(sheets, ref, role, group, resolve).filter((candidate) =>
      role !== 'label' || group === 'outputs' || ![...mapping.variables, ...mapping.inputs].some((existing) =>
        existing !== item && keyOf(existing.input) === keyOf(candidate))) : [];
    if (candidates.length === 1 && keyOf(candidates[0]) === keyOf(current)) { cleared.add(id); continue; }
    review.add(id);
    if (candidates.length === 1) suggestions.push({ id, explicit: ref, ref: candidates[0], patch,
      inputTarget: role === 'label' && group !== 'outputs' ? { group, index } : undefined,
      role: role !== 'label' ? 'Label' : group === 'outputs' ? 'Output' : 'Input' });
  }
  const counts = new Map();
  for (const { ref, role } of suggestions) if (role === 'Input') counts.set(keyOf(ref), (counts.get(keyOf(ref)) ?? 0) + 1);
  return { review: [...review], cleared: [...cleared], suggestions: suggestions.filter(({ ref, role }) =>
    role !== 'Input' || counts.get(keyOf(ref)) === 1) };
}
