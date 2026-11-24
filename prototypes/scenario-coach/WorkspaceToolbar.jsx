import React from 'react';
import IconAction from './IconAction.jsx';

const views = ['Economic Model', 'Scenario Results', 'Sensitivity', 'Decision Exploration'];

export function WorkspaceViews({ active, onSelect, analysis }) {
  return <div className="view-switch workspace-views" role="group" aria-label="Workbook views">
    {views.map((view) => <button key={view} disabled={!onSelect || (view !== views[0] && !analysis)}
      aria-pressed={active === view} onClick={() => onSelect(view)}>{view}</button>)}
  </div>;
}

export function ExportActions({ onModel, onAnalysis }) {
  return <div className="export-actions" role="group" aria-label="Excel exports">
    <IconAction icon="spreadsheet" label="Export Economic Model (.xlsx)" disabled={!onModel} onClick={onModel}/>
    <IconAction icon="fileChart" label="Export Complete Analysis (.xlsx)" disabled={!onAnalysis} onClick={onAnalysis}/>
  </div>;
}
