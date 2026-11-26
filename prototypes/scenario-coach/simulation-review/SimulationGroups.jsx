import React from 'react';
import { PanelHeading } from '../WhatIfWorkspace.jsx';

const layout = [
  ['results', ['Explore Simulation Results', 'simulationControls'], ['Simulation Results', 'simulationOutcome']],
  ['decision', ['Decision Alternatives', 'simulationAlternatives'], ['De-risking Analysis', 'simulationDecision']],
  ['advisor', ['Discover Insights', 'simulationInsights'], ['AI Management Advisor', 'simulationAdvisor']],
];

export const simulationViews = [
  ['Economic Model', 'model', 'configuration-content economic-model-content'],
  ['Simulation Results', 'results', 'simulationControls simulationOutcome'],
  ['De-risking Analysis', 'decision', 'simulationAlternatives simulationDecision'],
  ['Decision Advisor', 'advisor', 'simulationInsights simulationAdvisor'],
];

export default function SimulationGroups({ groups, toggleGroup, targets }) {
  return layout.map(([group, ...columns]) => <div className="workspace-group" data-group={group} key={group}>
    {columns.map(([title, id], i) => <div className={i ? 'workspace-output' : 'workspace-controls'} key={id}>
      <section>
        <PanelHeading {...{ title, id }} open={Boolean(groups[group])} toggle={() => toggleGroup(group)}/>
        <div {...{id}} hidden={!groups[group]} ref={targets[id]}/>
      </section>
    </div>)}
  </div>);
}
