import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addressOf, keyOf } from '../mapped-analysis.js';
import { editedSheets } from '../workbook-state.js';
import { DecisionDial } from '../DeRisking.jsx';
import { resetDecision } from '../de-risking.js';
import { comparisonValues, decisionSettings } from './decision-comparison.js';
import { ConfidenceInput, DecisionConfidenceChart, decisionRows } from './DecisionConfidenceChart.jsx';
import { useDecisionComparison } from './useDecisionComparison.js';
import SimulationResults, { SimulationViewControls } from './SimulationResults.jsx';
import IconAction from '../IconAction.jsx';
import { parseAlternatives } from './simulation-engine.js';
import DecisionSupport from './DecisionSupport.jsx';
import { parameterFields, distributionNames } from './distributions.js';
import { simulationRuns } from './run-settings.js';
import { updateTarget } from './result-exploration.js';
import EconomicSensitivity, { useEconomicSensitivity } from './EconomicSensitivity.jsx';
import { decisionEvidence } from './decision-evidence.js';

export default function SimulationSession({ mapping, resolve, inspect, edits, distributions, sourceSheets, slots, pendingCorrection, restored, notes, setNotes, reportSession, markDirty, book, fileToolbar, runRequest, drawText, seedText, exploration, setExploration }) {
  const confirmed = distributions;
  const [status, setStatus] = useState('');
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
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
  const outputFormat = inspect(output)?.format;
  const decisionFormat = inspect(decision)?.format;
  const referenceDecision = decision ? resolve(decision) : null;
  const [dial,updateDial] = useState(() => decision ? decisionSettings(referenceDecision,decisionFormat,restored?.decisionSettings,
    restored?.replay && restored.comparison ? parseAlternatives(restored.alternativeText) : [],restored?.view?.selected) : null);
  const setDial = next => { markDirty(); updateDial(next); };
  const request = useMemo(()=>({sheets:editedSheets(sourceSheets,edits),
    uncertainties:mapping.variables.map(({input})=>({input,distribution:confirmed[keyOf(input)]})),
    output,draws:Number(drawText),seed:Number(seedText)}),[sourceSheets,edits,mapping,confirmed,output,drawText,seedText]);
  const ready = mapping.variables.every(({ input }) => confirmed[keyOf(input)]);

  useEffect(() => () => worker.current?.terminate(), []);

  function cancel() {
    worker.current?.terminate();
    worker.current = null;
    setRunning(false);
    setStatus('Simulation canceled.');
  }

  function submit(replay = false) {
    if (!ready || pendingCorrection || worker.current) return;
    if (result && result.series.every(({invalid}) => invalid === 0)) {
      setStatus('');
      return;
    }
    try {
      simulationRuns(drawText);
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
          if (decision) result.series[0].value = referenceDecision;
          setResult(result);
          setView(prior => {
            const selected = 0;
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
      submit(true);
    } else if (runRequest) submit();
  }, [runRequest]);

  const complete = result && result.series.every(({invalid}) => invalid === 0);
  const values = dial ? comparisonValues(dial,referenceDecision) : [];
  const comparison = useDecisionComparison({request, baseline:complete ? result : null, decision,values,paused:pendingCorrection});
  const rows = decisionRows(comparison.result?.series,dial?.coverage);
  const decisionChart = rows && <DecisionConfidenceChart {...{rows,outputLabel,decisionLabel,outputFormat,decisionFormat}}
    original={referenceDecision} selected={dial.value} coverage={dial.coverage}/>;
  const session = { confirmed, drawText, seedText, alternativeText:'', comparison:false, independent:true, view,
    decisionSettings:dial, replay:Boolean(complete) };
  const snapshot = JSON.stringify(session);
  useEffect(() => { reportSession({revision:book.revision, snapshot}); }, [reportSession, book.revision, snapshot]);
  const runKey = JSON.stringify([confirmed, drawText, seedText, true]);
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
  const referenceScores = result?.series.find(({value}) => value === referenceDecision)?.sensitivity;
  const economicModel = useEconomicSensitivity({sourceSheets,edits,mapping,distributions,active:complete});
  const sensitivityChart = <EconomicSensitivity model={economicModel} scores={referenceScores}/>;
  const comparisonEvidence = rows ? decisionEvidence(comparison.result, {coverage:dial.coverage, direction:view.direction,
    selected:rows.findIndex(row=>row.value===dial.value),targetText:''},outputLabel,uncertaintyLabels,decisionLabel) : null;
  const support = { sensitivityChart, economicCurves:economicModel.curves,
    comparisonSelection:dial ? {original:referenceDecision, selected:dial.value, coverage:dial.coverage, rows, pending:!rows&&!comparison.result&&!comparison.status} : null,
    decisionChart, comparisonEvidence, comparison:rows ? {rows,coverage:dial.coverage,original:referenceDecision,selected:dial.value} : null, book, edits, notes, setNotes, runKey, assumptions, slots, fileToolbar, outputRef: output, decisionRef: decision };

  return <>
    {slots.simulationDecisionReset && dial && createPortal(<IconAction icon="reset" label="Reset to original decision."
      onClick={()=>setDial(prior=>resetDecision(prior,referenceDecision))}/>, slots.simulationDecisionReset)}
    {slots.simulationAlternatives && createPortal(decision && dial ? <>
      <DecisionDial input={{title:decisionLabel}} original={referenceDecision} decision={dial} change={setDial}
        format={decisionFormat} indicatorTooltips/>
      <div className="decision-confidence-controls">
        <label htmlFor="decision-confidence">Confidence level</label>
        <ConfidenceInput id="decision-confidence" label="De-risking confidence level" coverage={dial.coverage}
          onChange={coverage=>setDial(prior=>({...prior,coverage}))}/>
      </div>
      {comparison.progress!==null && <div className="simulation-confirm">
        <p role="status">Comparing decisions · {comparison.progress.toLocaleString()} of {Number(drawText).toLocaleString()} runs</p>
        <button type="button" onClick={comparison.cancel}>Cancel comparison</button>
      </div>}
      {comparison.status && <><p role={comparison.status==='Comparison canceled.'?'status':'alert'}>{comparison.status}</p>
        <button type="button" onClick={comparison.retry}>Retry comparison</button></>}
    </> : <p className="note">Map a decision input to compare alternatives.</p>, slots.simulationAlternatives)}
    {slots.simulationDecision && createPortal(decisionChart ?? (comparison.result?.series.some(({invalid})=>invalid>0) ?
      <div role="alert">
        <p>Some alternatives produced invalid trials. Comparison statistics are withheld.</p>
        <ul>{comparison.result.series.filter(({invalid})=>invalid>0).map(({value,invalid})=><li key={value}>
          Decision {value}: {invalid} of {Number(drawText).toLocaleString()} trials invalid
        </li>)}</ul>
      </div> : <p className="note">{decision ? 'Decision comparison appears when the requested evaluations are complete.' :
        'Map a decision input to compare alternatives.'}</p>), slots.simulationDecision)}
    {slots.simulationControls && createPortal(<div className="simulation-run">
      {running && <div className="simulation-confirm">
        <p role="status">{completed === Number(drawText) ? 'Summarizing outcomes…' : 'Simulation running · ' +
          completed.toLocaleString() + ' of ' + Number(drawText).toLocaleString() + ' runs completed'}</p>
        <button type="button" onClick={cancel}>Cancel simulation</button>
      </div>}
      {status && <p role={status === 'Simulation canceled.' ? 'status' : 'alert'}>{status}</p>}
      {complete && !pendingCorrection ? <SimulationViewControls view={view} setView={update=>{markDirty();setView(update);}} outputLabel={outputLabel} outputFormat={inspect(output)?.format} outcomes={result.series[view.selected]?.outcomes ?? result.series[0].outcomes}/> :
        !running && !status && <p className="note">{result ? 'Review invalid trials before exploring outcomes.' :
          'Confirm & run simulation in Analysis Configuration.'}</p>}
    </div>, slots.simulationControls)}
    {!pendingCorrection && (result ?
      <SimulationResults {...{ result, view, support, uncertaintyLabels, outputLabel, decisionLabel }}
        outputFormat={inspect(output)?.format} decisionFormat={inspect(decision)?.format}/> :
      <DecisionSupport {...support}/> )}
  </>;
}
