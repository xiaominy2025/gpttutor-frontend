import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { compactValue } from './analytical-display.js';
import { DiscoverInsights } from './DecisionAdvisor.jsx';
import { formatAdvisorText } from './advisor-display.js';
import { WhatIfResults } from './WhatIfWorkspace.jsx';
import SensitivityPanel from './SensitivityPanel.jsx';
import { DeRiskingResults } from './DeRisking.jsx';
import { evaluateAlternativeScenarios } from './de-risking.js';
import { sensitivitySampler } from './current-sensitivity.js';
import './decision-report.css';

const noop = () => {};
const show = (value, format) => Number.isFinite(value) ? compactValue(value, format, 'continuous') : '—';

function Table({ headings, rows }) {
  return <table><thead><tr>{headings.map((name, i) => <th key={i} scope="col">{name}</th>)}</tr></thead>
    <tbody>{rows.map((row, i) => <tr key={i}>{row.map((value, j) => j === 0
      ? <th key={j} scope="row">{value}</th> : <td key={j}>{value}</td>)}</tr>)}</tbody></table>;
}

function Section({ number, title, children }) {
  return <section><h2>{number}. {title}</h2>{children}</section>;
}

function Paragraphs({ text }) {
  return text.trim().split(/\n\s*\n/).map((paragraph, i) => <p className="report-paragraph" key={i}>{paragraph}</p>);
}

function evaluatedAlternative(analysis, decisions, critical) {
  if (!critical) return null;
  const overrides = Object.fromEntries(analysis.inputs.flatMap(({ key }) => {
    const value = decisions[key]?.value;
    return Number.isFinite(value) && value !== analysis.alternatives[0].values[key] ? [[key, value]] : [];
  }));
  if (!Object.keys(overrides).length) return null;
  try {
    const outcomes = evaluateAlternativeScenarios(analysis, overrides);
    const curve = sensitivitySampler(analysis, overrides).sample(critical.variable, analysis.confirmedInputs);
    return { outcomes, curve, signature: JSON.stringify(overrides), errors: [] };
  } catch { return null; }
}

function DecisionReport({ file, analysis, inspect, baseline, live, staticResult, variable, decisions, critical,
  insights, advice, businessContext, managementActions }) {
  const original = analysis.alternatives[0];
  const inputs = analysis.variables.filter(item => !item.indicator);
  const measureFormats = analysis.measures.map(item => inspect(item.cells[0])?.format);
  const inputValue = (item, value) => show(value, inspect(item.input)?.format);
  const alternate = evaluatedAlternative(analysis, decisions, critical);
  const scenarioNames = analysis.scenarios.map(item => item.title);
  const outcomeRows = analysis.rows.flatMap(({ scenario, entries }) => entries[0].values
    .map((value, i) => [scenario.title, analysis.measures[i].title, show(value, measureFormats[i])]));

  return <main className="decision-report">
    <header><p className="report-brand">Engent Labs</p><h1>Scenario Analysis Report</h1>
      <p>{file.name} · {new Intl.DateTimeFormat('en-US', { dateStyle: 'long' }).format(new Date())}</p></header>
    <Section number={1} title="Decision and Objectives">
      {businessContext.trim() && <><h3>Strategic objectives or business context</h3><Paragraphs text={businessContext}/></>}
      <h3>{original.title}</h3>
      {analysis.inputs.length > 0 && <Table headings={['Decision variable', 'Original value']}
        rows={analysis.inputs.map(item => [item.title, inputValue(item, original.values[item.key])])}/>}
      <Table headings={['Economic measure', 'Role', 'Preference']}
        rows={analysis.measures.map(({ title }, index) => [title, index ? 'Secondary' : 'Primary',
          !index && analysis.direction ? (analysis.direction === 'min' ? 'Minimize' : 'Maximize') : '—'])}/>
    </Section>
    <Section number={2} title="Uncertainties and Scenarios">
      {inputs.length > 0 && <Table headings={['Uncertain variable', 'Confirmed baseline', 'Current trial']}
        rows={inputs.map(item => [item.title, inputValue(item, analysis.confirmedInputs[item.key]), inputValue(item, baseline[item.key])])}/>}
      {inputs.length ? Array.from({ length: Math.ceil(analysis.scenarios.length / 4) }, (_, index) => {
        const scenarios = analysis.scenarios.slice(index * 4, index * 4 + 4);
        return <Table key={index} headings={['Scenario assumptions', ...scenarios.map(item => item.title)]}
          rows={inputs.map(item => [item.title, ...scenarios.map(scenario => inputValue(item, scenario.values[item.key]))])}/>;
      }) : <Table headings={['Configured scenario']} rows={scenarioNames.map(name => [name])}/>}
    </Section>
    <Section number={3} title="Scenario Results">
      <Table headings={['Complete scenario', 'Economic measure', 'Calculated outcome']} rows={outcomeRows}/>
      {live && <><h3>Current What-If trial</h3><Table headings={['Economic measure', 'Trial outcome']}
        rows={analysis.measures.map(({ title }, i) => [title, show(live.values[i], measureFormats[i])])}/></>}
      <div className="report-charts"><WhatIfResults analysis={analysis} live={live} inspect={inspect}/></div>
    </Section>
    <Section number={4} title="Sensitivity Analysis">
      <p>The Tornado Chart holds other uncertainties at their confirmed baselines. The selected Sensitivity Curve holds them at the current trial values.</p>
      <div className="report-charts"><SensitivityPanel analysis={analysis} baseline={baseline} live={live} variable={variable}
        staticResult={staticResult} choose={noop} inspect={inspect} open/></div>
    </Section>
    {alternate && <Section number={5} title="De-risking Analysis">
      <Table headings={['Decision variable', 'Original decision', 'Current alternative']}
        rows={analysis.inputs.map(item => [item.title, inputValue(item, original.values[item.key]), inputValue(item, decisions[item.key]?.value)])}/>
      <Table headings={['Complete scenario', 'Original primary outcome', 'Alternative primary outcome']}
        rows={alternate.outcomes.map((value, i) => [scenarioNames[i],
          show(analysis.rows[i].entries[0].values[0], measureFormats[0]), show(value, measureFormats[0])])}/>
      <div className="report-charts"><DeRiskingResults analysis={analysis} decisions={decisions} critical={critical} inspect={inspect}
        open reportResult={alternate}/></div>
    </Section>}
    {insights && <Section number={6} title="Discover Insights"><DiscoverInsights insights={insights}/></Section>}
    {advice && <Section number={7} title="AI Management Advisor"><p>AI-generated management advice.</p>
      <Paragraphs text={formatAdvisorText(advice)}/></Section>}
    {managementActions.trim() && <Section number={8} title="Your Management Actions">
      <p>Recorded by the decision maker.</p><Paragraphs text={managementActions}/></Section>}
  </main>;
}

export function printDecisionReport(snapshot) {
  return printReport(<DecisionReport {...snapshot}/>, 'Scenario Analysis Report');
}

export async function printReport(content, title) {
  const frame = document.createElement('iframe');
  frame.title = 'Decision report print preview';
  frame.setAttribute('aria-hidden', 'true');
  Object.assign(frame.style, { position: 'fixed', left: '-10000px', top: '0', width: '760px', height: '1080px', border: '0' });
  document.body.append(frame);
  const doc = frame.contentDocument;
  const printWindow = frame.contentWindow;
  const root = createRoot(doc.body.appendChild(doc.createElement('div')));
  const dispose = () => { root.unmount(); frame.remove(); };
  try {
    doc.title = title;
    const base = doc.createElement('base');
    base.href = document.baseURI;
    doc.head.append(base);
    const ready = [...document.querySelectorAll('link[rel="stylesheet"], style')].map(source => {
      const element = source.cloneNode(true);
      const loaded = element.tagName === 'LINK'
        ? new Promise((resolve, reject) => {
          element.onload = resolve;
          element.onerror = () => reject(Error('Report layout could not be loaded.'));
        }) : Promise.resolve();
      doc.head.append(element);
      return loaded;
    });
    await Promise.all(ready);
    flushSync(() => root.render(content));
    await doc.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    printWindow.addEventListener('afterprint', dispose, { once: true });
    printWindow.print();
  } catch (error) {
    dispose();
    throw error;
  }
}
