import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addressOf, keyOf } from '../mapped-analysis.js';
import { editedSheets } from '../workbook-state.js';
import { formatExcelValue } from '../excel-display.js';
import DistributionPanel from './DistributionPanel.jsx';
import SimulationResults from './SimulationResults.jsx';
import { parseAlternatives } from './simulation-engine.js';

export default function SimulationSession({ mapping, resolve, inspect, edits, sourceSheets, resultContainer, pendingCorrection }) {
  const [confirmed, setConfirmed] = useState({});
  const [drawText, setDrawText] = useState('1000');
  const [seedText, setSeedText] = useState('');
  const [alternativeText, setAlternativeText] = useState('');
  const [independent, setIndependent] = useState(false);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(0);
  const worker = useRef(null);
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
    event.preventDefault();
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

  return <>
    <DistributionPanel {...{ mapping, resolve, inspect, confirmed }} onConfirm={confirm}/>
    <section className="simulation-run" aria-labelledby="run-heading">
      <h2 id="run-heading">Run simulation</h2>
      <p className="note">Primary outcome: {outputLabel} · {addressOf(output)}</p>
      <form onSubmit={submit}>
        {decision && <label>Alternatives for {decisionLabel}
          <textarea rows="2" value={alternativeText} onChange={(event) => {
            setAlternativeText(event.target.value);
            invalidate();
          }} aria-describedby="decision-values-note"/>
          <small id="decision-values-note">Enter at least two values, separated by commas, in underlying workbook units.
            {' '}Reference value {formatExcelValue(resolve(decision), inspect(decision)?.format)}.</small>
        </label>}
        <div className="simulation-run-fields">
          <label>Draws per alternative<input inputMode="numeric" value={drawText}
            onChange={(event) => { setDrawText(event.target.value); invalidate(); }}/></label>
          <label>Random seed<input inputMode="numeric" value={seedText}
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
    </section>
    {result && resultContainer && !pendingCorrection && createPortal(<SimulationResults result={result}
      {...{ outputLabel, decisionLabel }} uncertaintyLabels={mapping.variables.map(({ input, label }) => resolve(label) || addressOf(input))} outputFormat={inspect(output)?.format}
      decisionFormat={inspect(decision)?.format} initialDirection={mapping.direction}/>, resultContainer)}
  </>;
}
