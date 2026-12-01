import React, { useLayoutEffect, useRef, useState } from 'react';
import { PanelHeading } from '../WhatIfWorkspace.jsx';

const layout = [
  ['results', ['Likelihood & Confidence', 'simulationControls'], ['Simulation Results', 'simulationOutcome']],
  ['decision', ['De-risking Analysis', 'simulationAlternatives'], ['De-risking Analysis', 'simulationDecision']],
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
  const groupNodes = useRef({});
  useLayoutEffect(() => {
    // Outer panel alignment is intrinsic CSS. Observe only the divider threshold.
    const contents = Object.values(groupNodes.current).flatMap(node =>
      [...node.querySelectorAll('#simulationControls, #simulationAlternatives, #simulationDecision, #simulationInsights, #simulationAdvisor')]);
    const desktop = window.matchMedia('(min-width: 811px)');
    const updateDividers = () => {
      for (const content of contents) {
        const panel = content.parentElement;
        const padding = parseFloat(getComputedStyle(panel).paddingBottom);
        const spare = panel.getBoundingClientRect().bottom - content.getBoundingClientRect().bottom - padding;
        content.toggleAttribute('data-content-end-divider', desktop.matches && !content.hidden && spare >= 32);
      }
    };
    const observer = new ResizeObserver(updateDividers);
    for (const content of contents) {
      observer.observe(content);
      observer.observe(content.parentElement);
    }
    desktop.addEventListener('change', updateDividers);
    updateDividers();
    return () => {
      observer.disconnect();
      desktop.removeEventListener('change', updateDividers);
    };
  }, []);

  return layout.map(([group, ...columns]) => <div className="workspace-group" data-group={group} key={group} ref={node => { groupNodes.current[group] = node; }}>
    {columns.map(([title, id], i) => <div className={i ? 'workspace-output' : 'workspace-controls'} key={id}>
      <section>
        <PanelHeading {...{ title, id }} open={Boolean(groups[group])} toggle={() => toggleGroup(group)}>
          {id === 'simulationAlternatives' && <div ref={targets.simulationDecisionReset}/>}
        </PanelHeading>
        <div {...{id}} hidden={!groups[group]} ref={targets[id]}/>
      </section>
      {group === 'results' && i === 1 && <section className="simulation-sensitivity-panel">
        <PanelHeading title="Sensitivity Analysis" id="simulationSensitivity" open={Boolean(groups.results && sensitivityOpen)}
          toggle={() => groups.results ? setSensitivityOpen(open => !open) : (setSensitivityOpen(true), toggleGroup('results'))}>
          <span className="mapping-info" tabIndex={0} aria-label="About economic-impact sensitivity"
            data-tooltip="Other uncertain inputs stay at their expected values. Decisions stay at workbook values. Endpoint differences can miss interior extremes and interactions. Spearman, when available, is monotonic association.">ⓘ</span>
        </PanelHeading>
        <div id="simulationSensitivity" hidden={!groups.results || !sensitivityOpen} ref={targets.simulationSensitivity}/>
      </section>}
    </div>)}
  </div>);
}
