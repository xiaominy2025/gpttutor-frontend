import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addressOf, keyOf } from '../mapped-analysis.js';
import { editedSheets } from '../workbook-state.js';
import { formatExcelValue } from '../excel-display.js';
import DistributionPanel from './DistributionPanel.jsx';
import SimulationResults, { SimulationViewControls } from './SimulationResults.jsx';
import IconAction from '../IconAction.jsx';
import { parseAlternatives } from './simulation-engine.js';
import DecisionSupport from './DecisionSupport.jsx';
import { parameterFields } from './distributions.js';

export default function SimulationSession({ mapping, resolve, inspect, edits, sourceSheets, slots, pendingCorrection, restored, notes, setNotes, save, book, fileToolbar }) {
  const [confirmed, setConfirmed] = useState(restored?.confirmed ?? {});
  const [drawText, setDrawText] = useState(restored?.drawText ?? '1000');
  const [seedText, setSeedText] = useState(restored?.seedText ?? '');
  const [alternativeText, setAlternativeText] = useState(restored?.alternativeText ?? '');
  const [independent, setIndependent] = useState(restored?.independent ?? false);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(0);
  const [view, setView] = useState(restored?.view ?? { coverage:80, selected:0, targetText:'', direction: mapping.direction });
  const worker = useRef(null);
  const resume = useRef(restored?.replay);
  const decision = mapping.inputs[0]?.input;
  const decisionLabel = decision && (resolve(mapping.inputs[0].label) || addressOf(decision));
  const output = mapping.objective.cells[0];
  const outputLabel = resolve(mapping.objective.label) || addressOf(output);
  const ready = mapping.variables.every(({ input }) => confirmed[keyOf(input)]);

  useEffect(() => () => worker.current?.terminate(), []);

  function invalidate(message = '') {
    worker.current?.terminate();
    worker.current = null;
    setRunning(false);
    setResult(null);
    setStatus(message);
  }

  function confirm(key, distribution) {
    setConfirmed(prior => ({ ...prior, [key]: distribution }));
    invalidate();
  }

  function submit(event) {
    event?.preventDefault();
    if (!ready || !independent || pendingCorrection || running) return;
    try {
      if (!/^\d+$/.test(drawText.trim()) || !/^\d+$/.test(seedText.trim())) {
        throw Error('Enter a whole number for draws and a nonnegative whole number for the seed.');
      }
      const alternatives = decision ? parseAlternatives(alternativeText) : [];
      const request = {
        sheets: editedSheets(sourceSheets, edits),
        uncertainties: mapping.variables.map(({ input }) => ({ input, distribution: confirmed[keyOf(input)] })),
        decision, alternatives, output, draws: Number(drawText), seed: Number(seedText),
      };
      const active = new Worker(new URL('./simulation-worker.js', import.meta.url), { type: 'module' });
      worker.current = active;
      setResult(null);
      setStatus('');
      setRunning(true);
      setCompleted(0);
      const finish = ({ result, error }) => {
        if (worker.current !== active) return;
        active.terminate();
        worker.current = null;
        setRunning(false);
        setResult(result ?? null);
        setStatus(error ?? '');
      };
      active.onmessage = ({ data }) => {
        if (worker.current !== active) return;
        if (data.completed !== undefined) setCompleted(data.completed);
        else finish(data);
      };
      active.onerror = () => finish({ error: 'The browser could not run the simulation Worker.' });
      active.postMessage(request);
    } catch (failure) {
      invalidate(failure.message);
    }
  }

  useEffect(() => {
    if (resume.current) {
      resume.current = false;
      submit();
    }
  }, []);

  const session = { confirmed, drawText, seedText, alternativeText, independent, view, replay: Boolean(result) };
  const runKey = JSON.stringify([confirmed, drawText, seedText, alternativeText, independent]);
  const uncertaintyLabels = mapping.variables.map(({ input, label }) => resolve(label) || addressOf(input));
  const assumptions = mapping.variables.flatMap(({ input }, i) => {
    const distribution = confirmed[keyOf(input)];
    if (!distribution) return [];
    const format = inspect(input)?.format;
    const printParameter = value => format?.includes('%')
      ? new Intl.NumberFormat('en-US', { style:'percent', maximumFractionDigits: 10 }).format(value)
      : String(value);
    const formatted = parameterFields[distribution.kind].map(([key, title]) =>
      title + ' ' + printParameter(distribution.parameters[key])).join(' · ');
    return [{ input, label: uncertaintyLabels[i], distribution, formatted }];
  });
  const support = { book, edits, notes, setNotes, runKey, assumptions, slots, fileToolbar, outputRef: output, decisionRef: decision };

  return <>
    {slots.simulationDistributions && createPortal(<DistributionPanel {...{ mapping, resolve, inspect, confirmed }} onConfirm={confirm}/>, slots.simulationDistributions)}
    {slots.simulationAlternatives && createPortal(decision ? <label>Alternatives for {decisionLabel}
          <textarea rows="2" maxLength={1000} value={alternativeText} onChange={(event) => {
            setAlternativeText(event.target.value);
            setView(prior => ({ ...prior, selected: 0 }));
            invalidate();
          }} aria-describedby="decision-values-note"/>
          <small id="decision-values-note">Enter at least two values, separated by commas, in underlying workbook units.
            {' '}Reference value {formatExcelValue(resolve(decision), inspect(decision)?.format)}.</small>
        </label> : <p className="note">Map a decision input to compare alternatives.</p>, slots.simulationAlternatives)}
    {slots.simulationControls && createPortal(<div className="simulation-run">
      <p className="note">Primary outcome: {outputLabel} · {addressOf(output)}</p>
      <form onSubmit={submit}>
        <div className="simulation-run-fields">
          <label>Draws per alternative<input inputMode="numeric" maxLength={20} value={drawText}
            onChange={(event) => { setDrawText(event.target.value); invalidate(); }}/></label>
          <label>Random seed<input inputMode="numeric" maxLength={20} value={seedText}
            onChange={(event) => { setSeedText(event.target.value); invalidate(); }}/></label>
        </div>
        <label className="independence"><input type="checkbox" checked={independent}
          onChange={(event) => { setIndependent(event.target.checked); invalidate(); }}/>
          I confirm the uncertainty inputs can be sampled independently for this run.</label>
        <p className="note">Normal inputs can draw values beyond the model’s practical range. Alternatives share the same uncertainty draws.</p>
        <div className="simulation-confirm">
          <button className="primary" type="submit" disabled={!ready || !independent || pendingCorrection || running}>Run simulation</button>
          {running && <button type="button" onClick={() => invalidate('Simulation canceled.')}>Cancel</button>}
          {!ready && <span>Confirm all uncertainty distributions.</span>}
        </div>
        {running && <p role="status">{completed === Number(drawText) ? "Summarizing outcomes…" : "Draws completed: " + completed.toLocaleString() + " of " + Number(drawText).toLocaleString()}</p>}
        {result && <p role="status"><a href="#simulation-results">View simulation results</a></p>}
        {status && <p role={status === 'Simulation canceled.' ? 'status' : 'alert'}>{status}</p>}
      </form>
      <SimulationViewControls {...{view,setView,outputLabel}} outputFormat={inspect(output)?.format}/>
    </div>, slots.simulationControls)}
    {fileToolbar && createPortal(<IconAction icon="save" label="Save Simulation project" disabled={pendingCorrection || running}
      onClick={() => save(session)}/>, fileToolbar)}
    {!pendingCorrection && (result ?
      <SimulationResults {...{ result, view, setView, support, uncertaintyLabels, outputLabel, decisionLabel }}
        outputFormat={inspect(output)?.format} decisionFormat={inspect(decision)?.format}/> :
      <DecisionSupport {...support}/> )}
  </>;
}
