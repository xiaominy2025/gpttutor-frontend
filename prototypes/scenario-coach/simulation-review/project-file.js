import { encodeWorkbook, openProject, businessContextLimit, managementActionsLimit } from '../project.js';
import { workbookSizeLimit } from '../model.js';
import { checkWorkbook } from '../workbook-state.js';
import { readWorkbook } from '../workbook.js';
import { keyOf } from '../mapped-analysis.js';
import { validateDistribution } from './distributions.js';
import { createRandom, parseAlternatives } from './simulation-engine.js';

const application = 'engent-labs-simulation-coach';
const scenario = 'engent-labs-scenario-coach';
const bounded = (value, limit) => typeof value === 'string' && value.length <= limit;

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
  if (workspace.mapping.inputs.length > 1 || workspace.mapping.scenarios.length) throw Error('Invalid Simulation mappings.');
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
  if (session !== null) {
    if (!workspace.confirmed || !session || !bounded(session.drawText, 20) || !bounded(session.seedText, 20) ||
        !bounded(session.alternativeText, 1000) || typeof session.independent !== 'boolean' ||
        typeof session.replay !== 'boolean' || !session.confirmed || Array.isArray(session.confirmed) ||
        typeof session.confirmed !== 'object') throw Error('Invalid simulation settings.');
    const keys = workspace.mapping.variables.map(({ input }) => keyOf(input));
    for (const [key, value] of Object.entries(session.confirmed)) {
      if (!keys.includes(key)) throw Error('Invalid confirmed distribution mapping.');
      if (value !== null) validateDistribution(value);
    }
    const view = session.view;
    if (!view || !Number.isInteger(view.coverage) || view.coverage < 50 || view.coverage > 99 ||
        !['min','max'].includes(view.direction) || !Number.isInteger(view.selected) || view.selected < 0 || view.selected >= 6 ||
        !bounded(view.targetText, 100) || (view.targetText && !Number.isFinite(Number(view.targetText)))) throw Error('Invalid result display settings.');
    if (session.replay) {
      const decisions = workspace.mapping.inputs.length ? parseAlternatives(session.alternativeText) : [null];
      if (!session.independent || !keys.every(key => session.confirmed[key]) || !/^\d+$/.test(session.seedText.trim()) ||
          !/^\d+$/.test(session.drawText.trim()) || Number(session.drawText) < 2 || Number(session.drawText) > 20000 ||
          view.selected >= decisions.length) throw Error('Invalid saved run.');
      createRandom(Number(session.seedText));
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
