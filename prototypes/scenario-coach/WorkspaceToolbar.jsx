import React from 'react';
import IconAction from './IconAction.jsx';

const views = [['Economic Model', 'model', 'economic-model-content'],
  ['Scenario Results', 'results', 'scenario-results-content'],
  ['De-risking Analysis', 'decision', 'decision-input-content decision-results-content']];

export function WorkspaceViews({ visibility, onSelect, analysis, canDerisk }) {
  return <div className="view-switch workspace-views" role="group" aria-label="Workbook views">
    {views.map(([title, key, controls]) => <button key={key} disabled={!onSelect || (key === 'decision' ? !canDerisk : key !== 'model' && !analysis)}
      aria-controls={controls} aria-pressed={Boolean(visibility?.[key])} onClick={() => onSelect(key)}>{title}</button>)}
  </div>;
}

export function ExportActions({ onModel, onAnalysis }) {
  return <div className="export-actions" role="group" aria-label="Excel exports">
    <IconAction icon="spreadsheet" label="Export Economic Model (.xlsx)" disabled={!onModel} onClick={onModel}/>
    <IconAction icon="fileChart" label="Export Complete Analysis (.xlsx)" disabled={!onAnalysis} onClick={onAnalysis}/>
  </div>;
}
