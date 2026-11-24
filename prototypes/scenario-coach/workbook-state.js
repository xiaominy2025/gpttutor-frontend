import { createWorkbookEngine, validateWorkbookCache } from './workbook-engine.js';

const checkedSources = new WeakSet();

export function editedSheets(sheets, edits) {
  if (!Array.isArray(edits) || edits.length > 500) throw Error('Too many or invalid workbook edits.');
  const bySheet = new Map();
  const seen = new Set();
  for (const { sheet, cell, value, formula } of edits) {
    const source = sheets.find((item) => item.name === sheet);
    if (typeof sheet !== 'string' || !source ||
      !/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(cell) ||
      formula !== undefined && (typeof formula !== 'string' || !formula.trim() || formula.length > 500) ||
      formula === undefined && !Number.isFinite(value) && (typeof value !== 'string' || value.length > 2000)) {
      throw Error('Invalid workbook edit.');
    }
    const key = JSON.stringify([sheet, cell]);
    if (seen.has(key)) throw Error('Duplicate workbook edit.');
    seen.add(key);
    const map = bySheet.get(sheet) ?? {};
    const format = source.cells[cell]?.format;
    map[cell] = formula === undefined ? { value } : { formula, value: '' };
    if (format !== undefined) map[cell].format = format;
    bySheet.set(sheet, map);
  }
  return sheets.map((sheet) => ({ ...sheet, cells: { ...sheet.cells, ...bySheet.get(sheet.name) } }));
}

export function checkWorkbook(sheets, edits) {
  if (!checkedSources.has(sheets)) {
    validateWorkbookCache(sheets);
    checkedSources.add(sheets);
  }
  const edited = editedSheets(sheets, edits);
  const engine = createWorkbookEngine(edited);
  const current = engine.run();
  return { sheets: edited, engine, current };
}

export function prepareEdit(ref, value) {
  if (value.startsWith('=')) return { ...ref, formula: value };
  if (value.trim() !== '' && Number.isFinite(Number(value))) return { ...ref, value: Number(value) };
  return { ...ref, value };
}
