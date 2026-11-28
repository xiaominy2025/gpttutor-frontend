import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import IconAction from '../IconAction.jsx';
import { DiscoverInsights, ManagementActions } from '../DecisionAdvisor.jsx';
import { businessContextLimit } from '../project.js';
import { printReport } from '../DecisionReport.jsx';
import { checkWorkbook } from '../workbook-state.js';
import { downloadWorkbook } from '../workbook-export.js';
import { advisorEnvelope, fixturePerspective, questions } from './decision-evidence.js';
import { liveEvidence } from './live-advisor.js';
import { useLiveAdvisor } from './useLiveAdvisor.js';
import { simulationWorksheets } from './report-rows.js';
import { managementInsights } from './management-insights.js';
import { independenceStatement } from './run-settings.js';

const paragraphs = text => text.split(/\n\s*\n/).map((part,i) => <p key={i} className="report-paragraph">{part}</p>);

export default function DecisionSupport({ evidence, notes, setNotes, assumptions, outputRef, decisionRef,
  book, edits, format, alternative, chance, charts, analysis, comparison, economicCurves, economicModel, outputFormat, decisionFormat, comparisonSelection, insightFormat, targetCustom, targetLikelihood, fileToolbar, slots }) {
  const [error, setError] = useState('');
  const insights = evidence ? managementInsights({evidence,format:insightFormat,alternative,curves:economicCurves,
    comparisonSelection,targetCustom,targetLikelihood}) : null;
  const advisorEvidence=evidence ? liveEvidence({evidence,assumptions,comparisonSelection,economicModel,
    outputFormat,decisionFormat,targetCustom,targetLikelihood}) : null;
  const advisor=useLiveAdvisor(advisorEvidence,notes.context);
  const preview=(!advisor.available && evidence) ? advisorEnvelope(evidence,notes.context) : null;
  const previewKey=preview && JSON.stringify([advisorEvidence,notes.context]);
  const currentPreview=previewKey && notes.advice?.key===previewKey && notes.advice.text===fixturePerspective(preview) ? notes.advice.text : null;
  const update = (field, value) => setNotes(prior => ({ ...prior, [field]: value }));
  async function action(task) {
    setError('');
    try { await task(); } catch (failure) { setError(failure.message); }
  }

  return <>
    {slots?.simulationInsights && createPortal(insights ? <div role="region" aria-label="Discover Insights">
      <DiscoverInsights {...{ insights }} prompts={questions}/>
    </div> : <p className="note">Run a complete simulation to discover insights.</p>, slots.simulationInsights)}
    {slots?.simulationAdvisor && createPortal(<div role="region" aria-label="AI Management Advisor">
      {!advisor.available && <p className="note">Live AI is unavailable in this local session. You can continue with Discover Insights and record your Management Actions.</p>}
      <div className="perspective-form"><label className="perspective-context" htmlFor="simulation-business-context">Strategic objectives or business context (optional)</label>
        <textarea id="simulation-business-context" rows="2" maxLength={businessContextLimit} value={notes.context}
          placeholder="e.g., How should we make this investment decision given our organization's risk tolerance (risk-taking, risk-neutral or risk-averse)?"
          onChange={event => update('context', event.target.value)}/>
      {advisor.available ? <IconAction icon={advisor.loading?'loading':'sparkle'} label="Generate Advisor considerations"
        disabled={!advisorEvidence || advisor.loading} onClick={advisor.generate}/> :
        <IconAction icon="sparkle" label="Preview Advisor considerations" disabled={!preview}
          onClick={()=>update('advice',{key:previewKey, source:'local-fixture', text:fixturePerspective(preview)})}/>}</div>
      {advisor.loading && <p className="note" role="status">Preparing management considerations…</p>}
      {advisor.error && <p role="alert">{advisor.error}</p>}
      {(advisor.narrative || currentPreview) && <div className="perspective-narrative" aria-live="polite">
        {currentPreview && <p className="note">Provider-free preview</p>}
        {paragraphs(advisor.narrative || currentPreview)}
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
        {advisor.narrative && <section><h2>AI Management Advisor considerations</h2>{paragraphs(advisor.narrative)}</section>}
        {currentPreview && <section><h2>Advisor considerations</h2><p>Provider-free preview</p>{paragraphs(currentPreview)}</section>}
        {notes.actions.trim() && <section><h2>Your Management Actions</h2><p>Recorded by the decision maker.</p>{paragraphs(notes.actions)}</section>}
      </main>, 'Simulation Decision Report'))}/>
    </div>, fileToolbar)}
    {error && <p role="alert">{error}</p>}
  </>;
}
