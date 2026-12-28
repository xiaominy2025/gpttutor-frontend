import React from 'react';
import IconAction from './IconAction.jsx';

const views = [['Economic Model', 'model', 'configuration-content economic-model-content'],
  ['Scenario Results', 'results', 'what-if-content scenario-results-content sensitivity-content'],
  ['De-risking Analysis', 'decision', 'decision-input-content decision-results-content'],
  ['Decision Advisor', 'advisor', 'discover-insights-content management-perspective-content']];

export function WorkspaceViews({ visibility, onSelect, available, modelLocked }) {
  return <div className="view-switch workspace-views" role="group" aria-label="Workbook views">
    {views.map(([title, key, controls]) => <button key={key} disabled={!available?.[key] || (key === 'model' && modelLocked)}
      aria-controls={controls} aria-pressed={Boolean(visibility?.[key])} onClick={() => onSelect(key)}>{title}</button>)}
  </div>;
}

export function ExportActions({ onModel, onReport }) {
  return <div className="export-actions" role="group" aria-label="Project exports">
    <IconAction icon="spreadsheet" label="Export Excel" disabled={!onModel} onClick={onModel}>Export Excel</IconAction>
    <IconAction icon="document" label="Export PDF" data-tooltip="Export decision report as PDF" disabled={!onReport} onClick={onReport}>Export PDF</IconAction>
  </div>;
}
