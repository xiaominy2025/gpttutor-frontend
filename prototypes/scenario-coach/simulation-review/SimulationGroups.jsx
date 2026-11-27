import React, { useState } from 'react';
import { PanelHeading } from '../WhatIfWorkspace.jsx';

const layout = [
  ['results', ['Likelihood & Confidence', 'simulationControls'], ['Simulation Results', 'simulationOutcome']],
  ['decision', ['Decision Alternatives', 'simulationAlternatives'], ['De-risking Analysis', 'simulationDecision']],
  ['advisor', ['Discover Insights', 'simulationInsights'], ['AI Management Advisor', 'simulationAdvisor']],
];

export const simulationViews = [
  ['Economic Model', 'model', 'configuration-content economic-model-content'],
  ['Simulation Results', 'results', 'simulationControls simulationOutcome simulationSensitivity'],
  ['De-risking Analysis', 'decision', 'simulationAlternatives simulationDecision'],
  ['Decision Advisor', 'advisor', 'simulationInsights simulationAdvisor'],
];

export default function SimulationGroups({ groups, toggleGroup, targets }) {
  const [sensitivityOpen, setSensitivityOpen] = useState(true);
  return layout.map(([group, ...columns]) => <div className="workspace-group" data-group={group} key={group}>
    {columns.map(([title, id], i) => <div className={i ? 'workspace-output' : 'workspace-controls'} key={id}>
      <section>
        <PanelHeading {...{ title, id }} open={Boolean(groups[group])} toggle={() => toggleGroup(group)}/>
        <div {...{id}} hidden={!groups[group]} ref={targets[id]}/>
      </section>
      {group === 'results' && i === 1 && <section className="simulation-sensitivity-panel">
        <PanelHeading title="Sensitivity Analysis" id="simulationSensitivity" open={Boolean(groups.results && sensitivityOpen)}
          toggle={() => groups.results ? setSensitivityOpen(open => !open) : (setSensitivityOpen(true), toggleGroup('results'))}>
          <span className="mapping-info" tabIndex={0} aria-label="About rank association"
            data-tooltip="Signed Spearman rank association. Near-zero scores can miss reversals and interactions. Association does not establish causation.">ⓘ</span>
        </PanelHeading>
        <div id="simulationSensitivity" hidden={!groups.results || !sensitivityOpen} ref={targets.simulationSensitivity}/>
      </section>}
    </div>)}
  </div>);
}
