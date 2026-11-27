import { validateSettings, validateWorkbook, workbookSizeLimit } from './model.js';

const validRef = (ref) => ref !== null && typeof ref === 'object' && typeof ref.sheet === 'string' &&
  /^[A-Z]{1,3}[1-9]\d{0,6}$/.test(ref.cell);
const optional = (ref) => ref == null || validRef(ref);
export const managementActionsLimit = 16000;
export const businessContextLimit = 600;
function validMapping(mapping, version, confirmed) {
  if (!mapping || !['min', 'max'].includes(mapping.direction)) return false;
  const item = (entry) => entry && (validRef(entry.input) || (version === 3 && !confirmed && entry.input === null)) && optional(entry.label);
  const source = (entry) => entry && optional(entry.name) && entry.sources && typeof entry.sources === 'object' &&
    !Array.isArray(entry.sources) && Object.values(entry.sources).every(optional);
  const output = (entry) => entry && optional(entry.label) && Array.isArray(entry.cells) && entry.cells.every(optional) &&
    (version === 2 || entry.cells.length <= 1 && !entry.paired);
  return [['variables', item, 12], ['inputs', item, 12], ['scenarios', source, 20],
    ...(version === 2 ? [['alternatives', (entry) => source(entry) && Number.isInteger(entry.slot), 10]] : []), ['secondary', output, 5]]
    .every(([key, validate, limit]) => Array.isArray(mapping[key]) && mapping[key].length <= limit && mapping[key].every(validate))
    && output(mapping.objective) && (version === 2 || !Object.hasOwn(mapping, 'alternatives'));
}

// Optional v3 state. Earlier v3 files without it still open with workspace defaults.
function validSession(session, mapping) {
  if (session == null) return true;
  const keys = entries => new Set(entries.filter(({ input }) => input)
    .map(({ input }) => JSON.stringify([input.sheet, input.cell])));
  const variables = keys(mapping.variables), decisions = keys(mapping.inputs);
  const validValues = (values, allowed, check) => values && typeof values === 'object' && !Array.isArray(values)
    && Object.entries(values).every(([key, value]) => allowed.has(key) && check(value));
  const decision = value => value && Number.isFinite(value.value) &&
    (value.min === null || Number.isFinite(value.min)) && (value.max === null || Number.isFinite(value.max)) &&
    (value.step === null || Number.isFinite(value.step) && value.step > 0);
  const advice = session.advisorResult;
  return validValues(session.trial, variables, Number.isFinite) &&
    validValues(session.decisionEdits, decisions, decision) &&
    (session.curveKey === '' || variables.has(session.curveKey)) &&
    (advice == null || typeof advice.key === 'string' && advice.key.length <= 7200 &&
      typeof advice.narrative === 'string' && advice.narrative.length <= 2400);
}

export function serializeProject(file, settings) {
  validateSettings(settings);
  return JSON.stringify({ application: 'engent-labs-scenario-coach', version: 1, file, settings });
}

export async function openProject(text) {
  if (text.length > 3_000_000) throw Error('Project exceeds the 3 MB local limit.');
  let project;
  try { project = JSON.parse(text); }
  catch { throw Error('The project file is not valid JSON.'); }
  if (project?.application !== 'engent-labs-scenario-coach' || ![1, 2, 3].includes(project.version)
    || typeof project.file?.name !== 'string' || !project.file.name || project.file.name.length > 255
    || typeof project.file.data !== 'string' || project.file.data.length > Math.ceil(workbookSizeLimit / 3) * 4) {
    throw Error('Choose a valid Scenario Analysis Coach project.');
  }
  if (project.version === 1) {
    validateSettings(project.settings);
    const bytes = Uint8Array.from(atob(project.file.data), (character) => character.charCodeAt(0));
    await validateWorkbook(bytes);
  } else {
    const { workspace } = project;
    const { mapping } = workspace ?? {};
    if (!workspace || typeof workspace.confirmed !== 'boolean' || !Array.isArray(workspace.edits) ||
      (workspace.managementActions !== undefined && (typeof workspace.managementActions !== 'string' ||
        workspace.managementActions.length > managementActionsLimit)) ||
      (workspace.businessContext !== undefined && (typeof workspace.businessContext !== 'string' ||
        workspace.businessContext.length > businessContextLimit)) ||
      !validMapping(mapping, project.version, workspace.confirmed) ||
      (project.version === 3 && !validSession(project.session, mapping)) ||
      (workspace.review !== undefined && (!Array.isArray(workspace.review) || workspace.review.length > 300 ||
        workspace.review.some((id) => typeof id !== 'string' ||
          !/^(scenarios:\d{1,2}:\d{1,2}|(decisions|outputs):\d{1,2}:[01])$/.test(id)))) ||
      (workspace.reference !== undefined && (!Number.isInteger(workspace.reference) || workspace.reference < 0 ||
        workspace.reference >= Math.max(1, mapping.scenarios.length)))) throw Error('Choose a valid worksheet-mapped project.');
  }
  return project;
}

export function encodeWorkbook(bytes) {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
