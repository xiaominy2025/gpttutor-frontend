import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import IconAction from '../IconAction.jsx';
import { DiscoverInsights, ManagementActions } from '../DecisionAdvisor.jsx';
import { businessContextLimit } from '../project.js';
import { printReport } from '../DecisionReport.jsx';
import { checkWorkbook } from '../workbook-state.js';
import { downloadWorkbook } from '../workbook-export.js';
import { advisorEnvelope, discoverInsights, fixturePerspective, questions } from './decision-evidence.js';
import { simulationWorksheets } from './report-rows.js';
import { independenceStatement } from './run-settings.js';

const paragraphs = text => text.split(/\n\s*\n/).map((part,i) => <p key={i} className="report-paragraph">{part}</p>);

export default function DecisionSupport({ evidence, notes, setNotes, runKey, assumptions, outputRef, decisionRef,
  book, edits, format, alternative, chance, charts, analysis, comparison, comparisonEvidence, fileToolbar, slots }) {
  const [error, setError] = useState('');
  const insights = evidence ? discoverInsights(evidence, format, alternative, chance) : null;
  if (insights && comparisonEvidence) insights.findings[2] = discoverInsights(comparisonEvidence,format,alternative,chance).findings[2];
  const advisorEvidence = comparisonEvidence ?? evidence;
  const envelope = advisorEvidence ? advisorEnvelope(advisorEvidence, notes.context) : null;
  const key = envelope && JSON.stringify([runKey, envelope.evidence, envelope.context]);
  const current = key && notes.advice?.key === key && notes.advice.text === fixturePerspective(envelope) ? notes.advice : null;
  const update = (field, value) => setNotes(prior => ({ ...prior, [field]: value }));
  async function action(task) {
    setError('');
    try { await task(); } catch (failure) { setError(failure.message); }
  }

  return <>
    {slots?.simulationInsights && createPortal(insights ? <div role="region" aria-label="Discover Insights">
      <p className="note">These empirical findings use the confirmed model and independently sampled inputs.</p>
      <DiscoverInsights {...{ insights }} prompts={questions}/>
    </div> : <p className="note">Run a complete simulation to discover insights.</p>, slots.simulationInsights)}
    {slots?.simulationAdvisor && createPortal(<div role="region" aria-label="AI Management Advisor">
      <p className="note">Live AI is unavailable in this local build. The provider-free preview demonstrates the Advisor’s management framing.</p>
      <div className="perspective-form"><label className="perspective-context">Strategic objectives or business context (optional)
        <textarea rows="2" maxLength={businessContextLimit} value={notes.context} onChange={event => update('context', event.target.value)}/>
      </label>
      <IconAction icon="sparkle" label="Preview Advisor considerations" disabled={!envelope} onClick={() => update('advice', {
        key, source: 'local-fixture', text: fixturePerspective(envelope) })}/></div>
      {notes.advice && <div className="perspective-narrative" aria-live="polite">
        <p className="note">{current ? 'Provider-free preview' : 'Stale preview from earlier inputs'}</p>
        {paragraphs(notes.advice.text)}
      </div>}
      <ManagementActions value={notes.actions} onChange={value => update('actions', value)}/>
    </div>, slots.simulationAdvisor)}
    {fileToolbar && createPortal(<div className="simulation-file-actions" role="group" aria-label="Simulation exports">
      <IconAction icon="spreadsheet" label="Export Excel" disabled={!evidence} onClick={() => action(() => downloadWorkbook(book.bytes, edits, checkWorkbook(book.sheets, edits),
        simulationWorksheets(evidence, assumptions, outputRef, decisionRef, analysis, comparison), book.file.name))}/>
      <IconAction icon="document" label="Print PDF Decision Report" disabled={!evidence} onClick={() => action(() => printReport(<main className="decision-report simulation-print">
        <style>{'@page { @bottom-left { content: "Engent Labs · Simulation Coach"; } }'}</style>
        <header><p className="report-brand">Engent Labs</p><h1>Simulation Decision Report</h1><p>{book.file.name}</p></header>
        <section><h2>Economic objective</h2><p>{evidence.output} · {evidence.direction === 'min' ? 'Minimize' : 'Maximize'}</p>
          <p>{evidence.target === null ? 'Target unspecified' : 'Target ' + format(evidence.target)} · Central coverage {evidence.coverage}%</p>
          {notes.context.trim() && paragraphs(notes.context)}
        </section>
        <section><h2>Assumptions</h2><p>{evidence.draws} simulation runs · Seed {evidence.seed}. {independenceStatement}</p>
          {assumptions.map(({ label, distributionName, formatted }, i) => <p key={i}>{label} · {distributionName} · {formatted}</p>)}
        </section>
        <section><h2>Simulation results</h2><table><thead><tr>
          {['Decision','Expected','Lower','Upper','Target probability'].map(label => <th key={label}>{label}</th>)}
        </tr></thead><tbody>{evidence.alternatives.map(row => <tr key={row.value ?? 'reference'}>
          <th>{alternative(row.value)}</th><td>{format(row.mean)}</td><td>{format(row.low)}</td><td>{format(row.high)}</td><td>{chance(row.probability)}</td>
        </tr>)}</tbody></table></section>
        {comparison && <section><h2>Decision comparisons</h2><p>{comparison.coverage}% central range</p>
          <table><thead><tr>{['Decision','Expected','Lower','Upper'].map(label=><th key={label}>{label}</th>)}</tr></thead>
          <tbody>{comparison.rows.map(({value,mean,low,high})=><tr key={value}><th>{alternative(value)}</th>
            <td>{format(mean)}</td><td>{format(low)}</td><td>{format(high)}</td></tr>)}</tbody></table></section>}
        <section className="report-charts"><h2>{analysis?.mode ?? 'Outcome and decision charts'}</h2>{charts}</section>
        <section><h2>Discover Insights</h2><DiscoverInsights {...{ insights }} prompts={questions}/></section>
        {current && <section><h2>Advisor considerations</h2><p>Provider-free preview</p>{paragraphs(current.text)}</section>}
        {notes.actions.trim() && <section><h2>Your Management Actions</h2><p>Recorded by the decision maker.</p>{paragraphs(notes.actions)}</section>}
      </main>, 'Simulation Decision Report'))}/>
    </div>, fileToolbar)}
    {error && <p role="alert">{error}</p>}
  </>;
}
