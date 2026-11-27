import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addressOf, keyOf } from '../mapped-analysis.js';
import { editedSheets } from '../workbook-state.js';
import { formatExcelValue } from '../excel-display.js';
import SimulationResults, { SimulationViewControls } from './SimulationResults.jsx';
import IconAction from '../IconAction.jsx';
import { parseAlternatives } from './simulation-engine.js';
import DecisionSupport from './DecisionSupport.jsx';
import { parameterFields, distributionNames } from './distributions.js';
import { simulationRuns } from './run-settings.js';
import { updateTarget } from './result-exploration.js';
import EconomicSensitivityPreview from './EconomicSensitivityPreview.jsx';

export default function SimulationSession({ mapping, resolve, inspect, edits, distributions, sourceSheets, slots, pendingCorrection, restored, notes, setNotes, save, book, fileToolbar, runRequest, drawText, seedText, exploration, setExploration }) {
  const confirmed = distributions;
  const [alternativeText, setAlternativeText] = useState(restored?.alternativeText ?? '');
  const [appliedAlternatives, setAppliedAlternatives] = useState('');
  const [status, setStatus] = useState('');
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [comparisonAttempt, setComparisonAttempt] = useState(false);
  const [completed, setCompleted] = useState(0);
  const defaultView = { mode:'confidence', coverage:80, selected:0, targetText:'', direction:mapping.direction };
  const view = exploration ?? defaultView;
  const setView = update => setExploration(prior => update(prior ?? defaultView));
  const worker = useRef(null);
  const resume = useRef(restored?.replay);
  const decision = mapping.inputs[0]?.input;
  const decisionLabel = decision && (resolve(mapping.inputs[0].label) || addressOf(decision));
  const output = mapping.objective.cells[0];
  const outputLabel = resolve(mapping.objective.label) || addressOf(output);
  const ready = mapping.variables.every(({ input }) => confirmed[keyOf(input)]);

  useEffect(() => () => worker.current?.terminate(), []);

  function cancel() {
    worker.current?.terminate();
    worker.current = null;
    setRunning(false);
    setStatus('Simulation canceled.');
  }

  function submit(comparisonText = '', replay = false) {
    if (!ready || pendingCorrection || worker.current) return;
    if (result && result.series.every(({invalid}) => invalid === 0) && appliedAlternatives === comparisonText) {
      setStatus('');
      return;
    }
    setComparisonAttempt(Boolean(comparisonText));
    try {
      const alternatives = comparisonText ? parseAlternatives(comparisonText) : [];
      const request = {
        sheets: editedSheets(sourceSheets, edits),
        uncertainties: mapping.variables.map(({ input }) => ({ input, distribution: confirmed[keyOf(input)] })),
        decision:comparisonText ? decision : undefined, alternatives, output, draws:simulationRuns(drawText), seed:Number(seedText),
      };
      const active = new Worker(new URL('./simulation-worker.js', import.meta.url), { type: 'module' });
      worker.current = active;
      setStatus('');
      setRunning(true);
      setCompleted(0);
      const finish = ({ result, error }) => {
        if (worker.current !== active) return;
        active.terminate();
        worker.current = null;
        setRunning(false);
        if (result) {
          if (decision && !comparisonText) result.series[0].value = resolve(decision);
          setAppliedAlternatives(comparisonText);
          setResult(result);
          setView(prior => {
            const selected = replay ? prior.selected : 0;
            const next = {...prior, selected, direction:prior.direction ?? mapping.direction};
            if (result.series.some(({invalid}) => invalid)) return next;
            const targetKey = JSON.stringify([output, inspect(output)?.format ?? '']);
            if (replay && !next.targetKey && next.targetText) return {...next, targetKey, targetCustom:true};
            return updateTarget(next, targetKey, result.series[selected].outcomes);
          });
        }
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
      worker.current?.terminate();
      worker.current = null;
      setRunning(false);
      setStatus(failure.message);
    }
  }

  useEffect(() => {
    if (resume.current) {
      resume.current = false;
      submit(restored.comparison ? restored.alternativeText : '', true);
    } else if (runRequest) submit();
  }, [runRequest]);

  const complete = result && result.series.every(({invalid}) => invalid === 0);
  const session = { confirmed, drawText, seedText, alternativeText:appliedAlternatives || alternativeText,
    comparison:Boolean(appliedAlternatives), independent:true, view, replay:Boolean(complete) };
  const runKey = JSON.stringify([confirmed, drawText, seedText, appliedAlternatives, true]);
  const uncertaintyLabels = mapping.variables.map(({ input, label }) => resolve(label) || addressOf(input));
  const assumptions = mapping.variables.flatMap(({ input }, i) => {
    const distribution = confirmed[keyOf(input)];
    if (!distribution) return [];
    const format = inspect(input)?.format;
    const printParameter = value => format?.includes('%')
      ? new Intl.NumberFormat('en-US', { style:'percent', maximumFractionDigits: 10 }).format(value)
      : String(value);
    const formatted = parameterFields[distribution.kind].map(([key, title]) =>
      title + ' ' + printParameter(distribution.parameters[key]) +
        (distribution.sources?.[key] ? ' (' + addressOf(distribution.sources[key]) + ')' : '')).join(' · ');
    return [{ input, label: uncertaintyLabels[i], distribution, distributionName:distributionNames[distribution.kind], formatted }];
  });
  const preview = complete && new URLSearchParams(location.search).get('sensitivity-preview') === '1';
  const displayed = result?.series[view.selected];
  const sensitivityPreview = preview ? <EconomicSensitivityPreview {...{sourceSheets,edits,mapping,distributions}}
    scores={(!decision || displayed?.value === resolve(decision)) ? displayed?.sensitivity : undefined}/> : null;
  const support = { sensitivityPreview, book, edits, notes, setNotes, runKey, assumptions, slots, fileToolbar, outputRef: output, decisionRef: decision };

  return <>
    {slots.simulationAlternatives && createPortal(decision ? <form onSubmit={event => {
      event.preventDefault();
      if (!alternativeText.trim()) { setComparisonAttempt(true); setStatus('Enter at least two numerical decision values, separated by commas.'); return; }
      submit(alternativeText);
    }}>
      <label>Alternatives for {decisionLabel}
        <textarea rows="2" maxLength={1000} value={alternativeText} onChange={event => setAlternativeText(event.target.value)}
          aria-describedby="decision-values-note"/>
      </label>
      <p id="decision-values-note" className="note">Enter at least two values, separated by commas, in workbook units.
        {' '}Current value {formatExcelValue(resolve(decision), inspect(decision)?.format)}.</p>
      <button type="submit" disabled={running || pendingCorrection}>Compare alternatives</button>
      {running && comparisonAttempt && <button type="button" onClick={cancel}>Cancel comparison</button>}
      {status && comparisonAttempt && <p role={status === 'Simulation canceled.' ? 'status' : 'alert'}>{status}</p>}
    </form> : <p className="note">Map a decision input to compare alternatives.</p>, slots.simulationAlternatives)}
    {slots.simulationControls && createPortal(<div className="simulation-run">
      {running && <div className="simulation-confirm">
        <p role="status">{completed === Number(drawText) ? 'Summarizing outcomes…' : 'Simulation running · ' +
          completed.toLocaleString() + ' of ' + Number(drawText).toLocaleString() + ' runs completed'}</p>
        <button type="button" onClick={cancel}>Cancel simulation</button>
      </div>}
      {status && <p role={status === 'Simulation canceled.' ? 'status' : 'alert'}>{status}</p>}
      {complete && !pendingCorrection ? <SimulationViewControls {...{view,setView,outputLabel}} outputFormat={inspect(output)?.format} outcomes={result.series[view.selected]?.outcomes ?? result.series[0].outcomes}/> :
        !running && !status && <p className="note">{result ? 'Review invalid trials before exploring outcomes.' :
          'Confirm & run simulation in Analysis Configuration.'}</p>}
    </div>, slots.simulationControls)}
    {fileToolbar && createPortal(<IconAction icon="save" label="Save Simulation project" disabled={pendingCorrection || running}
      onClick={() => save(session)}/>, fileToolbar)}
    {!pendingCorrection && (result ?
      <SimulationResults {...{ result, view, setView, support, uncertaintyLabels, outputLabel, decisionLabel }}
        outputFormat={inspect(output)?.format} decisionFormat={inspect(decision)?.format}/> :
      <DecisionSupport {...support}/> )}
  </>;
}
