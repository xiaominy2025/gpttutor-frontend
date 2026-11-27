import { encodeWorkbook, openProject, businessContextLimit, managementActionsLimit } from '../project.js';
import { workbookSizeLimit } from '../model.js';
import { checkWorkbook } from '../workbook-state.js';
import { readWorkbook } from '../workbook.js';
import { keyOf } from '../mapped-analysis.js';
import { resolvedDistribution, validateDistribution } from './distributions.js';
import { createRandom, parseAlternatives } from './simulation-engine.js';
import { simulationRuns } from './run-settings.js';

const application = 'engent-labs-simulation-coach';
const scenario = 'engent-labs-scenario-coach';
const bounded = (value, limit) => typeof value === 'string' && value.length <= limit;
function validateSeed(seed) {
  if (!bounded(seed, 20) || !/^\d+$/.test(seed.trim())) throw Error('Invalid saved simulation seed.');
  createRandom(Number(seed));
}

function validateView(view) {
  if (!view || (view.mode !== undefined && !['confidence','likelihood'].includes(view.mode)) ||
      (view.targetKey !== undefined && !bounded(view.targetKey, 1000)) ||
      (view.targetCustom !== undefined && typeof view.targetCustom !== 'boolean') ||
      !Number.isInteger(view.coverage) || view.coverage < 50 || view.coverage > 99 ||
      !['min','max'].includes(view.direction) || !Number.isInteger(view.selected) || view.selected < 0 || view.selected >= 6 ||
      !bounded(view.targetText, 100) || (view.targetText && !Number.isFinite(Number(view.targetText)))) throw Error('Invalid result display settings.');
}

export function serializeSimulation(book, workspace, notes, session) {
  return JSON.stringify({ application, version: 1, file: { name: book.file.name, data: encodeWorkbook(book.bytes) },
    workspace, notes, session });
}

export async function openSimulation(text) {
  if (text.length > 3_100_000) throw Error('Project exceeds the local size limit.');
  const data = JSON.parse(text);
  if (data?.application !== application || data.version !== 1) throw Error('Choose a version 1 Simulation Coach project.');
  const { file, workspace, notes, session } = data;
  await openProject(JSON.stringify({ application: scenario, version: 3, file, workspace }));
  if (workspace.simulationRuns !== undefined && !bounded(workspace.simulationRuns, 20)) throw Error('Invalid simulation run count.');
  if (workspace.simulationSeed !== undefined) validateSeed(workspace.simulationSeed);
  if (workspace.simulationView != null) validateView(workspace.simulationView);
  if ((workspace.confirmed && workspace.mapping.inputs.length > 1) || workspace.mapping.scenarios.length) throw Error('Invalid Simulation mappings.');
  if (!notes || !bounded(notes.context, businessContextLimit) || !bounded(notes.actions, managementActionsLimit) ||
      (notes.advice !== null && (!notes.advice || !bounded(notes.advice.key, 16000) || !bounded(notes.advice.text, 3000) ||
        notes.advice.source !== 'local-fixture'))) throw Error('Invalid management notes.');
  const bytes = Uint8Array.from(atob(file.data), c => c.charCodeAt(0));
  if (!bytes.length || bytes.length > workbookSizeLimit) throw Error('Invalid embedded workbook.');
  const sheets = readWorkbook(bytes);
  const checked = checkWorkbook(sheets, workspace.edits);
  if (workspace.confirmed) {
    const mapping = workspace.mapping;
    const inputKeys = new Set();
    for (const { input } of [...mapping.variables, ...mapping.inputs]) {
      const cell = checked.sheets.find(sheet => sheet.name === input.sheet)?.cells[input.cell];
      const key = keyOf(input);
      if (inputKeys.has(key) || cell?.formula !== undefined || !Number.isFinite(cell?.value)) throw Error('Invalid input mappings.');
      inputKeys.add(key);
    }
    if (!mapping.variables.length || [mapping.objective, ...mapping.secondary].some(({ cells }) =>
      !cells[0] || !Number.isFinite(checked.current.get(cells[0])))) throw Error('Invalid outcome mappings.');
  }
  const legacy = workspace.confirmed && session?.confirmed && !Array.isArray(session.confirmed) &&
    typeof session.confirmed === 'object' ? Object.fromEntries(Object.entries(session.confirmed).filter(([,value]) => value !== null)) : {};
  const distributions = workspace.distributions ?? legacy;
  const inputs = new Map(workspace.mapping.variables.flatMap(({input}) => input ? [[keyOf(input),input]] : []));
  if (!distributions || Array.isArray(distributions) || typeof distributions !== 'object') throw Error('Invalid distribution assumptions.');
  for (const [key, distribution] of Object.entries(distributions)) {
    const input = inputs.get(key);
    if (!input) throw Error('Invalid distribution input.');
    validateDistribution(distribution);
    const units = checked.sheets.find(sheet => sheet.name === input.sheet)?.cells[input.cell]?.format?.includes('%') ? 'percent' : 'number';
    if (distribution.units !== undefined && distribution.units !== units) throw Error('Invalid distribution units.');
    if (distribution.sources !== undefined && (!distribution.sources || Array.isArray(distribution.sources) ||
        typeof distribution.sources !== 'object')) throw Error('Invalid parameter mappings.');
    for (const [parameter, ref] of Object.entries(distribution.sources ?? {})) {
      if (!Object.hasOwn(distribution.parameters, parameter) || !ref || typeof ref.sheet !== 'string' ||
          !/^[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(ref.cell) ||
          !checked.sheets.find(sheet => sheet.name === ref.sheet)?.cells[ref.cell]) throw Error('Invalid parameter source.');
    }
    if (workspace.confirmed) {
      const resolved = resolvedDistribution(distribution, checked.current.get);
      if (Object.entries(resolved.parameters).some(([parameter,value]) => value !== distribution.parameters[parameter])) {
        throw Error('Saved parameter values require reconfirmation.');
      }
    }
  }
  if (workspace.confirmed && ![...inputs.keys()].every(key => distributions[key])) {
    // Earlier builds allowed a worksheet mapping to be confirmed before entering the distributions.
    if (workspace.distributions !== undefined || session?.replay) throw Error('Missing confirmed distributions.');
    workspace.confirmed = false;
  }
  workspace.distributions = distributions;
  if (session !== null) {
    if (!session || !bounded(session.drawText, 20) || !bounded(session.seedText, 20) ||
        !bounded(session.alternativeText, 1000) || typeof session.independent !== 'boolean' ||
        typeof session.replay !== 'boolean' || !session.confirmed || Array.isArray(session.confirmed) ||
        typeof session.confirmed !== 'object') throw Error('Invalid simulation settings.');
    const keys = workspace.mapping.variables.map(({ input }) => keyOf(input));
    for (const [key, value] of Object.entries(session.confirmed)) {
      if (!keys.includes(key)) throw Error('Invalid confirmed distribution mapping.');
      if (value !== null) validateDistribution(value);
      if (session.replay && JSON.stringify(distributions[key]) !== JSON.stringify(value)) throw Error('Saved run assumptions differ from the confirmed configuration.');
    }
    const settings=session.decisionSettings;
    if (settings != null && (!workspace.mapping.inputs.length || !Number.isFinite(settings.value) ||
      !Number.isInteger(settings.coverage) || settings.coverage<50 || settings.coverage>99 ||
      !((settings.min===null && settings.max===null) || (Number.isFinite(settings.min) && Number.isFinite(settings.max) &&
        settings.min<settings.max && settings.value>=settings.min && settings.value<=settings.max)))) throw Error('Invalid saved decision settings.');
    const view = session.view;
    validateView(view);
    if (session.comparison !== undefined && typeof session.comparison !== 'boolean') throw Error('Invalid saved comparison mode.');
    session.comparison ??= Boolean(workspace.mapping.inputs.length && session.alternativeText.trim());
    if (session.replay) {
      const count = session.comparison && workspace.mapping.inputs.length ? parseAlternatives(session.alternativeText).length : 1;
      if (!workspace.confirmed || !session.independent || !keys.every(key => session.confirmed[key]) ||
          (session.comparison && !workspace.mapping.inputs.length) || view.selected >= count ||
          (workspace.simulationSeed !== undefined && workspace.simulationSeed !== session.seedText) ||
          (workspace.simulationRuns !== undefined && workspace.simulationRuns !== session.drawText)) throw Error('Invalid saved run.');
      simulationRuns(session.drawText);
      validateSeed(session.seedText);
    }
    workspace.simulationRuns ??= session.drawText;
    if (session.seedText.trim() && /^\d+$/.test(session.seedText.trim()) && Number(session.seedText) <= 0xFFFFFFFF) {
      workspace.simulationSeed ??= session.seedText;
    }
  }
  return { file, bytes, sheets, workspace, notes, session };
}

export function saveSimulation(book, workspace, notes, session) {
  const url = URL.createObjectURL(new Blob([serializeSimulation(book, workspace, notes, session)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = book.file.name.replace(/\.xlsx$/i, '') + '.simulation.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
