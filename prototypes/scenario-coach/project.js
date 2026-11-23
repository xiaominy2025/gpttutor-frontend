import { validateSettings, validateWorkbook, workbookSizeLimit } from './model.js';

export function serializeProject(file, settings) {
  validateSettings(settings);
  return JSON.stringify({ application: 'engent-labs-scenario-coach', version: 1, file, settings });
}

export async function openProject(text) {
  if (text.length > 3_000_000) throw Error('Project exceeds the 3 MB local limit.');
  const project = JSON.parse(text);
  if (project?.application !== 'engent-labs-scenario-coach' || project.version !== 1
    || typeof project.file?.name !== 'string' || !project.file.name || project.file.name.length > 255
    || typeof project.file.data !== 'string' || project.file.data.length > Math.ceil(workbookSizeLimit / 3) * 4) {
    throw Error('Choose a valid Scenario Analysis Coach project.');
  }
  validateSettings(project.settings);
  const bytes = Uint8Array.from(atob(project.file.data), (character) => character.charCodeAt(0));
  await validateWorkbook(bytes);
  return project;
}

export function encodeWorkbook(bytes) {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
