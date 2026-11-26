import React, { useState } from 'react';
import { DiscoverInsights, ManagementActions } from '../DecisionAdvisor.jsx';
import { businessContextLimit } from '../project.js';
import { printReport } from '../DecisionReport.jsx';
import { checkWorkbook } from '../workbook-state.js';
import { downloadWorkbook } from '../workbook-export.js';
import { advisorEnvelope, discoverInsights, fixturePerspective, questions } from './decision-evidence.js';
import { simulationWorksheets } from './report-rows.js';

const paragraphs = text => text.split(/\n\s*\n/).map((part,i) => <p key={i} className="report-paragraph">{part}</p>);

export default function DecisionSupport({ evidence, notes, setNotes, runKey, assumptions, outputRef, decisionRef,
  book, edits, format, alternative, chance, charts }) {
  const [error, setError] = useState('');
  const insights = evidence ? discoverInsights(evidence, format, alternative, chance) : null;
  const envelope = evidence ? advisorEnvelope(evidence, notes.context) : null;
  const key = envelope && JSON.stringify([runKey, envelope.evidence, envelope.context]);
  const current = key && notes.advice?.key === key && notes.advice.text === fixturePerspective(envelope) ? notes.advice : null;
  const update = (field, value) => setNotes(prior => ({ ...prior, [field]: value }));
  async function action(task) {
    setError('');
    try { await task(); } catch (failure) { setError(failure.message); }
  }

  return <>
    {insights && <section aria-labelledby="simulation-insights">
      <h2 id="simulation-insights">Discover Insights</h2>
      <p className="note">These empirical findings use the confirmed model and independently sampled inputs.</p>
      <DiscoverInsights {...{ insights }} prompts={questions}/>
    </section>}
    <section aria-labelledby="simulation-advisor">
      <h2 id="simulation-advisor">AI Management Advisor</h2>
      <p className="note">Live AI is unavailable in this local build. The provider-free preview demonstrates the Advisor’s management framing.</p>
      <label className="perspective-context">Strategic objectives or business context (optional)
        <textarea rows="2" maxLength={businessContextLimit} value={notes.context} onChange={event => update('context', event.target.value)}/>
      </label>
      <button type="button" disabled={!envelope} onClick={() => update('advice', {
        key, source: 'local-fixture', text: fixturePerspective(envelope) })}>Preview Advisor considerations</button>
      {notes.advice && <div className="perspective-narrative" aria-live="polite">
        <p className="note">{current ? 'Provider-free preview' : 'Stale preview from earlier inputs'}</p>
        {paragraphs(notes.advice.text)}
      </div>}
      <ManagementActions value={notes.actions} onChange={value => update('actions', value)}/>
    </section>
    {evidence && <section className="simulation-export" aria-label="Simulation exports">
      <button type="button" onClick={() => action(() => downloadWorkbook(book.bytes, edits, checkWorkbook(book.sheets, edits),
        simulationWorksheets(evidence, assumptions, outputRef, decisionRef), book.file.name))}>Export Excel</button>
      <button type="button" onClick={() => action(() => printReport(<main className="decision-report simulation-print">
        <style>{'@page { @bottom-left { content: "Engent Labs · Simulation Coach"; } }'}</style>
        <header><p className="report-brand">Engent Labs</p><h1>Simulation Decision Report</h1><p>{book.file.name}</p></header>
        <section><h2>Economic objective</h2><p>{evidence.output} · {evidence.direction === 'min' ? 'Minimize' : 'Maximize'}</p>
          <p>{evidence.target === null ? 'Target unspecified' : 'Target ' + format(evidence.target)} · Central coverage {evidence.coverage}%</p>
          {notes.context.trim() && paragraphs(notes.context)}
        </section>
        <section><h2>Assumptions</h2><p>{evidence.draws} draws per alternative · Seed {evidence.seed} · Independent inputs</p>
          {assumptions.map(({ label, distribution, formatted }, i) => <p key={i}>{label} · {distribution.kind} · {formatted}</p>)}
        </section>
        <section><h2>Simulation results</h2><table><thead><tr>
          {['Decision','Expected','Lower','Upper','Target probability'].map(label => <th key={label}>{label}</th>)}
        </tr></thead><tbody>{evidence.alternatives.map(row => <tr key={row.value ?? 'reference'}>
          <th>{alternative(row.value)}</th><td>{format(row.mean)}</td><td>{format(row.low)}</td><td>{format(row.high)}</td><td>{chance(row.probability)}</td>
        </tr>)}</tbody></table></section>
        <section className="report-charts"><h2>Outcome and decision charts</h2>{charts}</section>
        <section><h2>Discover Insights</h2><DiscoverInsights {...{ insights }} prompts={questions}/></section>
        {current && <section><h2>Advisor considerations</h2><p>Provider-free preview</p>{paragraphs(current.text)}</section>}
        {notes.actions.trim() && <section><h2>Your Management Actions</h2><p>Recorded by the decision maker.</p>{paragraphs(notes.actions)}</section>}
      </main>, 'Simulation Decision Report'))}>Print PDF Decision Report</button>
      {error && <p role="alert">{error}</p>}
    </section>}
  </>;
}
