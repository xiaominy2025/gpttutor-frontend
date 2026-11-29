import { readWorkbook } from './workbook.js';

const application = 'engent-labs-optimization-coach';
export function serializeProject(book, config, confirmed, actions, advisor, managementObjective = '') {
  const bytes = book.bytes;
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i,i+32768));
  return JSON.stringify({ application, version: 1, title: book.name, workbook: btoa(binary), config, confirmed, actions, managementObjective,
    previousAdvice: advisor.sections ?? advisor.previous ?? null });
}

export function openProject(text) {
  if (text.length > 22_000_000) throw Error('Project exceeds the supported size.');
  const data = JSON.parse(text);
  if (data?.application !== application || data.version !== 1 || typeof data.title !== 'string' ||
      typeof data.workbook !== 'string' || !Array.isArray(data.confirmed) || typeof data.actions !== 'string' ||
      (data.managementObjective !== undefined && (typeof data.managementObjective !== 'string' || data.managementObjective.length > 600)) ||
      data.actions.length > 16000 || data.title.length > 255) throw Error('Choose a supported Optimization Coach project.');
  const bytes = Uint8Array.from(atob(data.workbook), char => char.charCodeAt(0));
  if (bytes.length > 15_000_000) throw Error('Workbook exceeds the supported size.');
  const sheets = readWorkbook(bytes);
  const names = new Set(sheets.map(item => item.name));
  const cell = /^([A-Z]{1,3}[1-9]\d{0,6})$/;
  const mapping = ref => ref && names.has(ref.sheet) && typeof ref.range === 'string' &&
    ref.range.split(':').length <= 2 && ref.range.split(':').every(value => cell.test(value));
  const optional = value => value == null || mapping(value);
  const multiple = value => Array.isArray(value) && value.length > 0 && value.length <= 500 && value.every(mapping);
  const bound = value => value === '' || Number.isFinite(value) || mapping(value) || multiple(value) ||
    typeof value === 'string' && value.trim() && Number.isFinite(Number(value));
  const config = data.config;
  if (!sheets.length || !Array.isArray(config?.objective) || config.objective.length > 1 ||
      !config.objective.every(item => item && optional(item.label) && mapping(item.ref) &&
        ['minimize','maximize'].includes(item.direction)) ||
      !Array.isArray(config.variables) || config.variables.length > 500 ||
      !config.variables.every(item => item && optional(item.label) && (mapping(item.ref) || multiple(item.ref)) &&
        ['continuous','integer','binary'].includes(item.type) && bound(item.lower) && bound(item.upper)) ||
      !Array.isArray(config.constraints) || config.constraints.length > 2000 ||
      !config.constraints.every(item => item && optional(item.label) && mapping(item.left) &&
        ['<=','>=','='].includes(item.relation) && (optional(item.right) || Number.isFinite(item.right))) ||
      data.confirmed.length > 40000 || !data.confirmed.every(item => {
        const source = item && sheets.find(sheet => sheet.name === item.sheet)?.cells[item.cell];
        return Boolean(source) && (source.formula !== undefined || Number.isFinite(source.value)) &&
          (Number.isFinite(item.value) || typeof item.formula === 'string' && item.formula.trim() && item.formula.length <= 2048);
      })) throw Error('Project contains unsupported workbook edits or mappings.');
  const previousAdvice = Array.isArray(data.previousAdvice) &&
    (data.previousAdvice.length === 3 || data.previousAdvice.length === 1 && data.previousAdvice[0]?.[0] === '') &&
    data.previousAdvice.every(item => Array.isArray(item) && item.length === 2 &&
      item.every(part => typeof part === 'string' && part.length <= 5000)) ? data.previousAdvice : null;
  return { book: { name: data.title, bytes, sheets }, config, confirmed: data.confirmed, actions: data.actions, managementObjective: data.managementObjective ?? '', previousAdvice };
}
