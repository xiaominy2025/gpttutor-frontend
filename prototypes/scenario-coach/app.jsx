import { useWorkspaceTooltips } from './workspace-tooltips.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import EngentHeader from './EngentHeader.jsx';
import HostedHeader from './HostedHeader.jsx';
import logo from './engent-logo.png';
import { analyze, calculate, initialSettings, outputs, validateWorkbook, variables, workbookSizeLimit } from './model.js';
import { downloadProject, writeLocalProject } from './local-project-save.js';
import { encodeWorkbook, openProject, serializeProject } from './project.js';
import { constants, editableFormula } from './edits.js';
import { explore, scenarioRange } from './exploration.js';
import { readWorkbook, columnName } from './workbook.js';
import { discover } from './discovery.js';
import { confirmDiscoveredSetup, reviewConfirmedSetup } from './discovery-setup.js';
import DiscoveryReview from './DiscoveryReview.jsx';
import MappedWorkspace from './MappedWorkspace.jsx';
import IconAction from './IconAction.jsx';
import { ExportActions, WorkspaceViews } from './WorkspaceToolbar.jsx';
import { PanelHeading } from './WhatIfWorkspace.jsx';
import { AnalysisEvaluationError, createAnalysis, keyOf } from './mapped-analysis.js';
import { migrateDecision, proposedMapping } from './proposed-decision.js';
import { checkWorkbook, editedSheets } from './workbook-state.js';
import { mockNarrative } from './advisor.js';
import './style.css';
import './workspace.css';

const economicSheet = 'Capital planning economic model';
const keys = Object.keys(variables);
const legacyUpload = import.meta.env.DEV && new URLSearchParams(window.location.search).has('legacy');
const slots = ['C', 'D'];
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const fmt = (value) => typeof value === 'number' ? number.format(value) : value ?? '#DIV/0!';
const percent = (value) => fmt(value * 100) + '%';
const decisionLabel = (slot, settings) => `${slot} · +${settings.alternatives[slot + '43']} machines`;
const inputNumber = (event) => event.target.value === '' ? '' : Number(event.target.value);
const scenarioInputs = (scenario) => Object.fromEntries(keys.map((key) => [key, scenario[key]]));

function ProjectAction({ kind, name, disabled, onClick, children }) {
  return <IconAction icon={{ new: 'plus', open: 'folderOpen', save: 'save', saveAs: 'saveAs' }[kind]} label={name} data-tooltip={name} disabled={disabled} onClick={onClick}>{children}</IconAction>;
}

function App() {
  useWorkspaceTooltips();
  const [file, setFile] = useState(null);
  const [sheets, setSheets] = useState([]);
  const [settings, setSettings] = useState(() => structuredClone(initialSettings));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState('model');
  const [sheetName, setSheetName] = useState(economicSheet);
  const [selected, setSelected] = useState('B8');
  const [live, setLive] = useState(() => scenarioInputs(initialSettings.scenarios[0]));
  const [liveDecisions, setLiveDecisions] = useState(initialSettings.alternatives);
  const [shown, setShown] = useState(slots);
  const [sensitivity, setSensitivity] = useState('');
  const [comparison, setComparison] = useState('');
  const [advisor, setAdvisor] = useState(false);
  const [draft, setDraft] = useState(null);
  const [verified, setVerified] = useState(false);
  const [revising, setRevising] = useState(false);
  const [mapped, setMapped] = useState(null);
  const [pendingCorrection, setPendingCorrection] = useState(false);
  const [originalBytes, setOriginalBytes] = useState(null);
  const [workspaceKey, setWorkspaceKey] = useState(0);
  const projectHandle = useRef(null);
  const projectSession = useRef(null);
  const [restoredSession, setRestoredSession] = useState(null);
  const [projectName, setProjectName] = useState('');
  const [saving, setSaving] = useState(false);
  const fileOperation = useRef(false);
  const revision = useRef(0);
  const markDirty = () => { revision.current++; setDirty(true); setStatus('Unsaved changes'); };
  const projectPicker = useRef(null);
  const workbookPicker = useRef(null);
  const [replacement, setReplacement] = useState(null);
  const replaceDialog = useRef(null);
  useEffect(() => {
    const dialog = replaceDialog.current;
    if (replacement && !dialog.open) dialog.showModal();
    if (!replacement && dialog.open) dialog.close();
  }, [replacement]);
  function requestReplacement(action) {
    if (pendingCorrection || draft || replacement) return;
    if (dirty) setReplacement(() => action);
    else return action();
  }
  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const analysis = useMemo(() => {
    if (!file || draft || !verified) return {};
    try {
      const result = analyze(settings);
      const curves = explore(settings);
      return { result, curves };
    } catch (failure) { return { error: failure.message }; }
  }, [file, settings, draft, verified]);
  const liveResult = useMemo(() => {
    if (!file || draft || !verified || analysis.error) return {};
    try { return { cells: calculate(live, liveDecisions, settings.modelEdits) }; }
    catch (failure) { return { error: failure.message }; }
  }, [file, draft, verified, analysis.error, live, liveDecisions, settings.modelEdits]);

  function edit(next) {
    setSettings(next);
    setAdvisor(false);
    markDirty();
    setError('');
  }
  function replace(nextFile, nextSheets, next, unsaved, message) {
    projectHandle.current = null;
    projectSession.current = null;
    setRestoredSession(null);
    setProjectName('');
    revision.current++;
    setFile(nextFile);
    setSheets(nextSheets);
    setSettings(next);
    setLive(scenarioInputs(next.scenarios[next.reference]));
    setLiveDecisions(next.alternatives);
    setShown(slots);
    setSensitivity('');
    setComparison('');
    setView('model');
    setSheetName(economicSheet);
    setSelected('B8');
    setDraft(null);
    setMapped(null);
    setOriginalBytes(null);
    setWorkspaceKey((key) => key + 1);
    setRevising(false);
    setVerified(Boolean(nextFile));
    setAdvisor(false);
    setDirty(unsaved);
    setStatus(message);
    setError('');
  }
  async function load(event, project) {
    const chosen = event.target.files[0];
    event.target.value = '';
    if (chosen && !fileOperation.current) await requestReplacement(() => readFile(chosen, project));
  }

  async function openLocalProject() {
    if (fileOperation.current) return;
    if (typeof window.showOpenFilePicker !== 'function') {
      projectPicker.current.click();
      return;
    }
    fileOperation.current = true;
    setBusy(true);
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false, types: [{ description: 'Scenario Analysis Coach project', accept: { 'application/json': ['.json'] } }],
      });
      if (handle) {
        const chosen = await handle.getFile();
        fileOperation.current = false;
        await requestReplacement(() => readFile(chosen, true, handle));
      }
    } catch (failure) {
      if (failure.name !== 'AbortError') setError('Could not open the project. ' + failure.message);
    } finally {
      fileOperation.current = false;
      setBusy(false);
    }
  }

  async function readFile(chosen, project, handle = null) {
    fileOperation.current = true;
    setBusy(true);
    setError('');
    try {
      if (project) {
        if (chosen.size > 3_000_000) throw Error('Project exceeds the 3 MB local limit.');
        const saved = await openProject(await chosen.text());
        const bytes = Uint8Array.from(atob(saved.file.data), (char) => char.charCodeAt(0));
        const tabs = readWorkbook(bytes);
        if (saved.version >= 2) {
          if (saved.workspace.confirmed) {
            const checked = checkWorkbook(tabs, saved.workspace.edits);
            try { createAnalysis(checked.engine, checked.sheets, saved.workspace.mapping); }
            catch (error) { if (!(error instanceof AnalysisEvaluationError)) throw error; }
          } else editedSheets(tabs, saved.workspace.edits);
          replace(saved.file, tabs, structuredClone(initialSettings), false, 'Project opened');
          if (saved.version === 2) {
            const legacyMapping = saved.workspace.mapping;
            const single = legacyMapping.alternatives.length === 1 && Object.entries(legacyMapping.alternatives[0].sources)
              .every(([key, ref]) => ref && keyOf(ref) === key);
            setMapped({ ...saved.workspace, legacyMapping, confirmed: false, migration: !single,
              ...(single && { mapping: migrateDecision(legacyMapping, 0) }) });
          } else setMapped(saved.workspace);
          setOriginalBytes(bytes);
        } else replace(saved.file, tabs, saved.settings, false, 'Project opened');
        projectHandle.current = handle;
        setProjectName(chosen.name);
        setRestoredSession(saved.session ?? null);
      } else {
        if (chosen.size > workbookSizeLimit) throw Error('Workbook exceeds the 2 MB local limit.');
        const bytes = new Uint8Array(await chosen.arrayBuffer());
        const checked = legacyUpload && await validateWorkbook(bytes).then(() => true, () => false);
        let tabs, suggested;
        try { tabs = readWorkbook(bytes); suggested = discover(tabs); }
        catch (failure) { throw Error('Unsupported workbook: ' + failure.message); }
        replace({ name: chosen.name, data: encodeWorkbook(bytes) }, tabs,
          structuredClone(initialSettings), true, 'Review the suggested setup');
        if (!legacyUpload) {
          setMapped({ mapping: proposedMapping(suggested, tabs), edits: [], confirmed: false });
          setOriginalBytes(bytes);
          return;
        }
        setDraft(suggested);
        setVerified(checked);
        setSheetName(suggested.sheet);
        setSelected(suggested.variables[0]?.cell ?? 'A1');
      }
    } catch (failure) { setError(failure.message); }
    finally { fileOperation.current = false; setBusy(false); }
  }
  async function save(saveAs = false) {
    if (fileOperation.current || !file || draft || pendingCorrection || mapped?.migration) return;
    fileOperation.current = true;
    setSaving(true);
    const atSave = revision.current;
    try {
      const text = mapped
        ? JSON.stringify({ application: 'engent-labs-scenario-coach', version: 3, file, workspace: mapped, session: projectSession.current })
        : serializeProject(file, settings);
      const picker = typeof window.showSaveFilePicker === 'function' ? window.showSaveFilePicker.bind(window) : null;
      const written = await writeLocalProject({ text, name: projectName || file.name.replace(/\.xlsx$/i, '') + '.scenario.json',
        handle: projectHandle.current, saveAs, picker, download: downloadProject });
      if (!written) return;
      projectHandle.current = written.handle;
      if (written.downloaded) setStatus('Project download started. Verify the downloaded file before discarding changes.');
      else {
        setProjectName(written.name);
        const clean = revision.current === atSave;
        setDirty(!clean);
        setStatus(clean ? 'Project saved' : 'Unsaved changes');
        setError('');
        return clean;
      }
      setError('');
    } catch (failure) {
      setError('Could not save the project. ' + (failure.name === 'NotAllowedError' ? 'Check file permissions or try Save As.' : failure.message));
    } finally {
      fileOperation.current = false;
      setSaving(false);
    }
  }
  function modelEdit(value) {
    const modelEdits = { ...settings.modelEdits };
    if (value === undefined) delete modelEdits[selected];
    else modelEdits[selected] = value;
    const next = { ...settings, modelEdits };
    try {
      analyze(next);
      explore(next);
      calculate(initialSettings.scenarios[0], initialSettings.alternatives, modelEdits);
      edit(next);
    } catch (failure) { setError(failure.message); }
  }
  function locate(cell) {
    setView('model');
    setSheetName(economicSheet);
    setSelected(cell);
  }
  function editScenario(index, key, value) {
    edit({ ...settings, scenarios: settings.scenarios.map((row, i) => i === index ? { ...row, [key]: value } : row) });
  }
  function addScenario() {
    let suffix = settings.scenarios.length + 1;
    while (settings.scenarios.some((row) => row.name.trim().toLowerCase() === 'scenario ' + suffix)) suffix++;
    edit({ ...settings, scenarios: [...settings.scenarios, { ...settings.scenarios[settings.reference], name: 'Scenario ' + suffix }] });
  }
  function removeScenario(index) {
    edit({ ...settings, scenarios: settings.scenarios.filter((_, i) => i !== index),
      reference: settings.reference === index ? 0 : settings.reference - Number(settings.reference > index) });
  }
  const { result, curves } = analysis;
  const configuredKeys = settings.confirmedSetup?.variables.map(({ cell }) => cell) ?? keys;
  const activeLabel = (key) => settings.confirmedSetup?.variables.find(({ cell }) => cell === key)?.label ?? variables[key];
  const chosenSheet = sheets.find((sheet) => sheet.name === sheetName);
  const objective = (row) => edit({ ...settings, objective: row, secondary: settings.secondary.filter((cell) => cell !== row) });
  const mappedWorkspace = file && mapped && !mapped.migration;
  const upload = <div className="file-line">
    <input hidden ref={workbookPicker} aria-label="Excel economic model" disabled={busy}
      type="file" accept=".xlsx" onChange={(event) => load(event, false)}/>
    <IconAction icon="upload" label={file ? 'Replace Economic Model' : 'Upload Economic Model'} disabled={busy || saving || pendingCorrection}
      onClick={() => workbookPicker.current.click()}/>
    <div><span>{file?.name ?? 'Upload Economic Model'}</span>
      {!file && <p>Excel workbook (.xlsx)</p>}</div>
  </div>;
  return <>
    {['scenario-alpha', 'scenario-alpha-live', 'scenario-production'].includes(import.meta.env.MODE) ? <HostedHeader/> : <EngentHeader logoUrl={logo} pageName="Scenario Analysis Coach" status="Session unavailable"
      navigation={<a href="https://www.engentlabs.com/explore">Explore Decision Tools</a>}>
      <p>Account services are unavailable in the local preview.</p>
    </EngentHeader>}
    <main>
      <dialog ref={replaceDialog} aria-labelledby="replace-project-heading" onCancel={(event) => {
        event.preventDefault();
        if (!saving) setReplacement(null);
      }}>
        <h2 id="replace-project-heading">Unsaved project changes</h2>
        <p>Save this project before continuing, discard its changes, or cancel.</p>
        <button type="button" disabled={saving} onClick={async () => {
          if (!await save()) return;
          const action = replacement;
          setReplacement(null);
          await action();
        }}>Save and continue</button>
        <button type="button" disabled={saving} onClick={async () => {
          const action = replacement;
          setReplacement(null);
          await action();
        }}>Discard changes</button>
        <button type="button" autoFocus disabled={saving} onClick={() => setReplacement(null)}>Cancel</button>
        <p role="status">{status}</p>
        {error && <p role="alert">{error}</p>}
      </dialog>
      <div className="workbench-top">
        <div className="project-heading">
          <h1>Scenario Analysis Coach</h1>
          <p className="project-filename" role="status">{projectName || 'Untitled project'} · {busy ? 'Reading local file…' : file ? status : 'No project open'}{dirty && !status.includes('Unsaved changes') ? ' · Unsaved changes' : ''}</p>
        </div>
        <div className="toolbar" role="group" aria-label="Project controls">
          <ProjectAction kind="new" name="New Project" disabled={busy || saving || pendingCorrection} onClick={() =>
            requestReplacement(() => replace(null, [], structuredClone(initialSettings), false, 'New project'))}>New</ProjectAction>
          <ProjectAction kind="open" name="Open Project (.json)" disabled={busy || saving || pendingCorrection} onClick={openLocalProject}>Open</ProjectAction>
          <ProjectAction kind="save" name="Save Project (.json)" disabled={busy || saving || pendingCorrection || !file || Boolean(draft) || mapped?.migration} onClick={() => save()}>Save</ProjectAction>
          <ProjectAction kind="saveAs" name="Save As" disabled={busy || saving || pendingCorrection || !file || Boolean(draft) || mapped?.migration} onClick={() => save(true)}>Save As</ProjectAction>
          <input hidden ref={projectPicker} type="file" accept=".json" onChange={(event) => load(event, true)}/>
          <div id="scenario-project-exports">{!mappedWorkspace && <ExportActions/>}</div>
        </div>
      </div>
      {!mappedWorkspace && <div className="workbench mapped-workspace">
        {upload}
        <WorkspaceViews/>
        {!file && [
          ['model', ['Analysis Configuration', 'configuration-content'], [['Data & Model', 'economic-model-content']]],
          ['results', ['What-If Analysis', 'what-if-content'], [['Scenario Results', 'scenario-results-content'], ['Sensitivity Analysis', 'sensitivity-content']]],
          ['decision', ['De-risking Analysis — Decision Alternatives', 'decision-input-content'], [['De-risking Analysis', 'decision-results-content']]],
          ['advisor', ['Discover Insights', 'discover-insights-content'], [['AI Management Advisor', 'management-perspective-content']]],
        ].map(([group, [title, id], outputs]) => <div className="workspace-group" data-group={group} key={group}>
          <div className="workspace-controls">
            <section>
              <PanelHeading title={title} id={id} open={group === 'model'} disabled/>
              <div id={id} hidden={group !== 'model'}>{group === 'model' &&
                'Upload an Excel economic model or open an existing analysis project.'}</div>
            </section>
          </div>
          <div className="workspace-output">{outputs.map(([heading, content]) => <section key={content}>
            <PanelHeading title={heading} id={content} disabled/><div id={content} hidden/>
          </section>)}</div>
        </div>)}
      </div>}
      {(error || analysis.error) && <p className="error" role="alert">{error || analysis.error}</p>}
      {file && mapped?.migration && <section>
        <h2>Review the proposed decision</h2>
        <p>Choose which prior alternative to carry forward. Review its input values in Excel before confirming. The original project and its alternative mappings are preserved.</p>
        {mapped.legacyMapping.alternatives.map((item, index) => <button key={index} onClick={() => {
          setMapped({ ...mapped, mapping: migrateDecision(mapped.legacyMapping, index), migration: false });
          markDirty(); setStatus('Review migrated mappings');
        }}>{(item.name && sheets.find(({ name }) => name === item.name.sheet)?.cells[item.name.cell]?.value) || 'Alternative ' + (index + 1)}
          {' · '}{Object.values(item.sources).filter(Boolean).map(({ sheet, cell }) => sheet + '!' + cell).join(', ')}</button>)}
        {!mapped.legacyMapping.alternatives.length && <button onClick={() => {
          const { alternatives, ...mapping } = mapped.legacyMapping;
          setMapped({ ...mapped, mapping: { ...mapping, objective: { ...mapping.objective, paired: false, cells: mapping.objective.cells.slice(0, 1) },
            secondary: mapping.secondary.map((item) => ({ ...item, paired: false, cells: item.cells.slice(0, 1) })) }, migration: false });
          markDirty();
        }}>Review mappings</button>}
      </section>}
      {mappedWorkspace && <MappedWorkspace key={workspaceKey} sheets={sheets} project={mapped} file={file} upload={upload}
        bytes={originalBytes} restoredSession={restoredSession} sessionRef={projectSession} onSessionChange={markDirty} onCorrectionPending={setPendingCorrection} update={(next) => {
          setMapped(next); markDirty();
        }}/>}
      {file && !mapped && <div className="workbench" aria-busy={busy}>
        {draft ? <DiscoveryReview draft={draft} selected={selected} worksheet={chosenSheet} verify={verified}
          cancel={revising ? () => { setDraft(null); setRevising(false); setError(''); } : undefined}
          onChange={(next) => { setDraft(next); setError(''); }} confirm={() => {
            try {
              const proposed = confirmDiscoveredSetup(draft, draft.sheet);
              const priorReference = revising ? proposed.scenarios.findIndex(({ name }) =>
                name === settings.scenarios[settings.reference].name) : 0;
              const next = { ...proposed, reference: Math.max(0, priorReference),
                direction: revising && proposed.objective === settings.objective ? settings.direction : proposed.direction,
                ...(settings.modelEdits ? { modelEdits: settings.modelEdits } : {}) };
              analyze(next);
              replace(file, sheets, next, true, 'Setup confirmed');
            } catch (failure) { setError(failure.message); }
          }}/> : <section className="control-panel">
          <h2>What-If Analysis</h2>
          {settings.confirmedSetup && <p className="note">User-confirmed mappings · {settings.confirmedSetup.sheet}</p>}
          <button onClick={() => {
            setDraft(reviewConfirmedSetup(settings, economicSheet));
            setRevising(true);
            setView('model');
            setSheetName(economicSheet);
            setAdvisor(false);
          }}>Edit mappings</button>
          <details open><summary>Uncertain Variables</summary>
            <label>Load exploration starting point<select value="" disabled={Boolean(analysis.error)} onChange={(event) => {
              if (event.target.value !== '') setLive(scenarioInputs(settings.scenarios[Number(event.target.value)]));
            }}><option value="">Choose a scenario</option>{settings.scenarios.map((row, i) =>
              <option key={i} value={i}>{row.name}</option>)}</select></label>
            {configuredKeys.map((key) => <Uncertainty key={key} cell={key} label={activeLabel(key)} settings={settings} value={live[key]}
              onChange={(value) => setLive({ ...live, [key]: value })} locate={() => locate(key)}/>)}
          </details>
          <details open><summary>Decisions</summary>
            {slots.map((slot) => {
              const key = slot + '43';
              const defined = settings.alternatives[key];
              return <div className="decision" key={slot}>
                <div className="control-heading"><button className="cell-link" onClick={() => locate(key)}>{key}</button>
                  <label>Compare {slot}<input type="checkbox" checked={shown.includes(slot)}
                    disabled={shown.length === 1 && shown.includes(slot)} onChange={(event) =>
                      setShown(event.target.checked ? slots.filter((item) => shown.includes(item) || item === slot) : shown.filter((item) => item !== slot))}/></label></div>
                <label>{key} · Defined additional machines<input type="number" min="0" max="1000" step="1" value={defined}
                  onChange={(event) => edit({ ...settings, alternatives: { ...settings.alternatives, [key]: inputNumber(event) } })}/></label>
                <label>Explore {slot} · {liveDecisions[key]} machines <input aria-label={`Explore ${slot} machine count`} type="range"
                  min="0" max={Math.max(10, Number(defined), liveDecisions[key])} step="1" value={liveDecisions[key]}
                  onChange={(event) => setLiveDecisions({ ...liveDecisions, [key]: inputNumber(event) })}/></label>
                <button type="button" onClick={() => setLiveDecisions({ ...liveDecisions, [key]: Number(defined) })}
                  disabled={!Number.isInteger(defined) || defined < 0 || defined > 1000}>Load defined {slot}</button>
              </div>;
            })}
            <p className="note">Trial machine counts are hypothetical. The workbook does not establish operational feasibility.</p>
          </details>
          <details open><summary>Objectives</summary>
            <label>Primary objective<select value={settings.objective} onChange={(event) => objective(event.target.value)}>
              {Object.entries(outputs).map(([row, name]) => <option key={row} value={row}>{name} · {row}</option>)}</select></label>
            <label>Preference<select value={settings.direction} onChange={(event) => edit({ ...settings, direction: event.target.value })}>
              <option value="max">Maximize</option><option value="min">Minimize</option></select></label>
            <details><summary>Secondary outputs</summary>
              {Object.entries(outputs).filter(([row]) => row !== settings.objective).map(([row, name]) => <label key={row}>
                <input type="checkbox" checked={settings.secondary.includes(row)}
                  disabled={settings.secondary.length === 4 && !settings.secondary.includes(row)} onChange={(event) =>
                    edit({ ...settings, secondary: event.target.checked ? [...settings.secondary, row] : settings.secondary.filter((key) => key !== row) })}/>{name}</label>)}
            </details>
          </details>
          <details open><summary>Scenarios</summary>
            <label>Reference scenario<select value={settings.reference} onChange={(event) =>
              edit({ ...settings, reference: Number(event.target.value) })}>{settings.scenarios.map((row, i) => <option key={i} value={i}>{row.name}</option>)}</select></label>
            {settings.scenarios.map((row, i) => <details key={i} className="scenario-item">
              <summary>{row.name || 'Unnamed scenario'}</summary>
              <label>Scenario name<input value={row.name} maxLength={60}
                onChange={(event) => editScenario(i, 'name', event.target.value)}/></label>
              <div className="compact-fields">{configuredKeys.map((key) => <label key={key}>{activeLabel(key)} (%)<input type="number" step="any"
                value={row[key] === '' ? '' : Number((row[key] * 100).toPrecision(12))} onChange={(event) => {
                  const value = inputNumber(event);
                  editScenario(i, key, value === '' ? '' : value / 100);
                }}/></label>)}</div>
              <button disabled={settings.scenarios.length === 1} onClick={() => removeScenario(i)}>Remove {row.name || 'scenario'}</button>
            </details>)}
            <button disabled={settings.scenarios.length === 20} onClick={addScenario}>Add scenario</button>
          </details>
        </section>}
        <div className="output-panel">
          <section>
            <div className="view-heading"><h2>Economic Model / Results</h2>
              <div className="view-switch" role="group" aria-label="Workspace view">
                <button aria-pressed={view === 'model'} onClick={() => setView('model')}>Model</button>
                <button disabled={Boolean(draft)} aria-pressed={view === 'results'} onClick={() => setView('results')}>Results</button>
              </div>
            </div>
            {view === 'model' && chosenSheet && <Worksheet sheet={chosenSheet} sheets={sheets} selectSheet={(name) => {
              setSheetName(name); setSelected('A1'); setError('');
            }} selected={selected} selectCell={(cell) => { setSelected(cell); setError(''); }}
              edits={settings.modelEdits ?? {}} active={!draft && verified} modelEdit={modelEdit} setObjective={objective}
              locateVariable={() => document.getElementById('trial-' + selected)?.focus()}
              locateDecision={() => document.querySelector('[aria-label="Explore ' + selected[0] + ' machine count"]')?.focus()}/>}
            {liveResult.cells && <LivePreview settings={settings} cells={liveResult.cells} shown={shown}/>}
            {liveResult.error && <p role="alert" className="error">{liveResult.error}</p>}
          </section>
          {view === 'results' && result && <>
            <Comparison settings={settings} result={result}/>
            <Curves settings={settings} curves={curves} shown={shown} live={live}
              sensitivity={sensitivity} setSensitivity={setSensitivity} comparison={comparison} setComparison={setComparison}/>
            <Insights settings={settings} result={result} curves={curves}/>
            <section><h2>Management Actions</h2>
              <button onClick={() => setAdvisor(true)}>Generate mock management narrative</button>
              {advisor && <div aria-live="polite"><p className="note">Deterministic mock</p>{mockNarrative(settings, result, curves).map(([heading, text]) =>
                <div key={heading}><h3>{heading}</h3><p>{text}</p></div>)}</div>}
            </section>
          </>}
        </div>
      </div>}
    </main>
  </>;
}

function Uncertainty({ cell, label, settings, value, onChange, locate }) {
  const [low, high] = scenarioRange(settings.scenarios, cell);
  const valid = Number.isFinite(low) && Number.isFinite(high) && low < high;
  const [entry, setEntry] = useState(null);
  function commit() {
    if (entry === null) return;
    const next = Number(entry) / 100;
    if (entry !== '' && Number.isFinite(next) && next >= -1 && next <= 10) onChange(next);
    setEntry(null);
  }
  return <div className="uncertainty">
    <div className="control-heading"><button className="cell-link" onClick={locate}>{cell}</button><strong>{label}</strong></div>
    <div className="range-track">
      {Number.isFinite(low) && Number.isFinite(high) && settings.scenarios.map((row, index) =>
        <span className="scenario-marker" data-tooltip={row.name + ' ' + percent(row[cell])} aria-hidden="true"
          key={index} style={{ left: (valid ? (row[cell] - low) / (high - low) * 100 : 50) + '%' }}/>)}
      <input className="trial-slider" id={'trial-' + cell} type="range" aria-label={variables[cell] + ' exploration'}
        min={valid ? low : 0} max={valid ? high : 1} step="any"
        value={valid ? Math.max(low, Math.min(high, value)) : .5} disabled={!valid}
        onChange={(event) => { setEntry(null); onChange(inputNumber(event)); }}/>
    </div>
    <div className="range-label"><span>{Number.isFinite(low) ? percent(low) : '—'}</span>
      <span>{Number.isFinite(high) ? percent(high) : '—'}</span></div>
    <label>Trial value (%)<input aria-label={variables[cell] + ' trial value'} type="number" step="any" min="-100" max="1000"
      value={entry ?? Number((value * 100).toPrecision(12))} onChange={(event) => setEntry(event.target.value)}
      onBlur={commit} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}/></label>
    {valid && (value < low || value > high) && <p className="note">Trial value is outside the scenario range.</p>}
    <ul className="marker-key">{settings.scenarios.map((row, index) =>
      <li key={index}>{row.name} {Number.isFinite(row[cell]) ? percent(row[cell]) : '—'}</li>)}</ul>
  </div>;
}

function Worksheet({ sheet, sheets, selectSheet, selected, selectCell, edits, active, modelEdit, setObjective, locateVariable, locateDecision }) {
  const economic = active && sheet.name === economicSheet;
  const original = sheet.cells[selected];
  const editable = economic && (Object.hasOwn(constants, selected) || editableFormula(selected));
  const authored = Object.hasOwn(edits, selected) ? edits[selected] : original?.formula ? '=' + original.formula : original?.value ?? '';
  const [draft, setDraft] = useState(null);
  const grid = useRef(null);
  useEffect(() => { setDraft(null); }, [sheet.name, selected, authored]);
  useEffect(() => {
    const scroller = grid.current;
    if (!scroller || !scroller.clientHeight) return;
    const active = scroller.querySelector('[aria-pressed="true"]');
    if (!active) return;
    const parent = scroller.getBoundingClientRect();
    const bounds = active.getBoundingClientRect();
    if (bounds.top < parent.top + 36) scroller.scrollTop += bounds.top - parent.top - 36;
    else if (bounds.bottom > parent.bottom) scroller.scrollTop += bounds.bottom - parent.bottom;
    if (bounds.left < parent.left) scroller.scrollLeft += bounds.left - parent.left;
    else if (bounds.right > parent.right) scroller.scrollLeft += bounds.right - parent.right;
  }, [sheet.name, selected]);
  let values;
  try { if (economic) values = calculate(initialSettings.scenarios[0], initialSettings.alternatives, edits); }
  catch { values = {}; }
  return <>
    <label>Worksheet<select aria-label="Worksheet" value={sheet.name} onChange={(event) => selectSheet(event.target.value)}>
      {sheets.map((item) => <option key={item.name}>{item.name}</option>)}</select></label>
    <form className="formula-bar" onSubmit={(event) => {
      event.preventDefault();
      if (!editable || draft === null) return;
      modelEdit(Object.hasOwn(constants, selected) && draft.trim() !== '' ? Number(draft) : draft);
    }}>
      <label>{selected} · Formula / value<input value={draft ?? authored} onChange={(event) => setDraft(event.target.value)} readOnly={!editable}/></label>
      {editable && <button type="submit" disabled={draft === null}>Apply model edit</button>}
      {editable && Object.hasOwn(edits, selected) && <button type="button" onClick={() => modelEdit(undefined)}>Restore original</button>}
    </form>
    {economic && <>
      {Object.hasOwn(variables, selected) && <button onClick={locateVariable}>Explore {variables[selected]}</button>}
      {['C43', 'D43'].includes(selected) && <button onClick={locateDecision}>Explore decision {selected[0]}</button>}
      {/^[CD]/.test(selected) && Object.hasOwn(outputs, selected.slice(1)) &&
        <button onClick={() => setObjective(selected.slice(1))}>Use {outputs[selected.slice(1)]} as objective</button>}
    </>}
    <p className="note">{economic ? 'Model view uses workbook starting inputs. Trial results appear below.' : 'Original worksheet snapshot. Summary values are saved Excel values.'}</p>
    <div ref={grid} className="sheet-scroll" role="region" aria-label="Worksheet cells">
      <table className="sheet-grid"><thead><tr><th scope="col">Row</th>
        {Array.from({ length: sheet.colCount }, (_, i) => <th scope="col" key={i}>{columnName(i + 1)}</th>)}</tr></thead>
        <tbody>{Array.from({ length: sheet.rowCount }, (_, i) => <tr key={i}><th scope="row">{i + 1}</th>
          {Array.from({ length: sheet.colCount }, (_, j) => {
            const cell = columnName(j + 1) + (i + 1);
            const raw = sheet.cells[cell]?.value;
            const value = values && Object.hasOwn(values, cell) ? values[cell] : raw;
            const mapped = economic && (Object.hasOwn(variables, cell) || ['C43', 'D43'].includes(cell));
            return <td key={cell}><button type="button" aria-label={cell + (value !== undefined ? ' ' + fmt(value) : '')}
              data-cell={cell} tabIndex={cell === selected ? 0 : -1}
              aria-pressed={cell === selected} className={mapped ? 'mapped' : ''} onClick={() => selectCell(cell)}
              onKeyDown={(event) => {
                const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
                if (!step) return;
                event.preventDefault();
                const row = i + step[0], col = j + step[1];
                if (row < 0 || row >= sheet.rowCount || col < 0 || col >= sheet.colCount) return;
                const address = columnName(col + 1) + (row + 1);
                selectCell(address);
                grid.current.querySelector('[data-cell="' + address + '"]')?.focus({ preventScroll: true });
              }}>{value === undefined ? '' : fmt(value)}</button></td>;
          })}</tr>)}</tbody>
      </table>
    </div>
  </>;
}

function LivePreview({ settings, cells, shown }) {
  return <div className="live"><h3>Live exploration · {outputs[settings.objective]}</h3>
    <dl>{shown.map((slot) => <div key={slot}><dt>Column {slot} · {cells[slot + '43']} added machines</dt>
      <dd>{fmt(cells[slot + settings.objective])}</dd></div>)}</dl>
    {shown.length === 2 && <p>D compared with C: {fmt(cells['D' + settings.objective] - cells['C' + settings.objective])}.</p>}
  </div>;
}

function Comparison({ settings, result }) {
  const selected = [settings.objective, ...settings.secondary];
  const values = result.rows.flatMap((row) => row.values);
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const position = (value) => 100 * (value - min) / (max - min || 1);
  return <section><h2>Scenario Comparison</h2>
    <figure aria-hidden="true"><figcaption>{outputs[settings.objective]} by scenario</figcaption>
      {result.rows.map((row) => <div className="chart-group" key={row.name}>
        <span>{row.name}</span>{row.values.map((value, i) => <div className="track" key={i}>
          <div className={'bar alt' + i + (row.winner === slots[i] ? ' best-bar' : '')} style={{ left: Math.min(position(value), position(0)) + '%',
            width: Math.abs(position(value) - position(0)) + '%' }}/>
          <span className="chart-zero" style={{ left: position(0) + '%' }}/>
        </div>)}</div>)}</figure>
    <p className="legend">{slots.map((slot) => <span key={slot}>{decisionLabel(slot, settings)}</span>)}</p>
    <div className="table-wrap" role="region" aria-label="Decision comparison table" tabIndex={0}>
      <table><caption>Decision and scenario results</caption><thead><tr><th>Scenario</th><th>Alternative</th>
        {selected.map((row) => <th key={row}>{outputs[row]}</th>)}<th>Preference</th></tr></thead>
        <tbody>{result.rows.flatMap((row) => slots.map((slot) => <tr key={row.name + slot} className={row.winner === slot ? 'preferred' : ''}>
          <th scope="row">{row.name}</th><td>{decisionLabel(slot, settings)}</td>{selected.map((key) => <td key={key}>{fmt(row.cells[slot + key])}</td>)}
          <td>{row.winner === 'Tie' ? 'Tie' : row.winner === slot ? 'Preferred' : '—'}</td>
        </tr>))}</tbody></table>
    </div>
  </section>;
}

function Curves({ settings, curves, shown, live, sensitivity, setSensitivity, comparison, setComparison }) {
  const rank = (index) => [...curves].sort((a, b) => b.impact[index] - a.impact[index]);
  const ranked = [...curves].sort((a, b) => Math.max(...b.impact) - Math.max(...a.impact));
  const gapRanked = [...curves].sort((a, b) => b.gapImpact - a.gapImpact);
  const selection = (key, fallback) => curves.find((curve) => curve.cell === key) ?? fallback;
  const options = curves.map((curve) => <option key={curve.cell} value={curve.cell}>{variables[curve.cell]}</option>);
  const single = selection(sensitivity, ranked[0]);
  const pair = selection(comparison, gapRanked[0]);
  const reference = settings.scenarios[settings.reference].name;
  return <>
    <section><h2>Sensitivity Explorer</h2>
      <p>Other inputs stay at {reference}. Suggested variable: {variables[ranked[0].cell]}, by largest sampled objective range for either decision.</p>
      <label>Sensitivity variable<select value={sensitivity} onChange={(event) => setSensitivity(event.target.value)}>
        <option value="">Suggested · {variables[ranked[0].cell]}</option>{options}</select></label>
      <Curve curve={single} settings={settings} shown={shown} current={live[single.cell]}/>
      {slots.map((slot, i) => <p key={slot}>{decisionLabel(slot, settings)} ranking: {rank(i).map((item) =>
        `${variables[item.cell]} (${fmt(item.impact[i])})`).join(', ')}.</p>)}
    </section>
    <section><h2>Decision Exploration</h2>
      <p>Other inputs stay at {reference}. Suggested variable: {variables[gapRanked[0].cell]}, by largest sampled change in the C–D objective gap.</p>
      <label>Comparison variable<select value={comparison} onChange={(event) => setComparison(event.target.value)}>
        <option value="">Suggested · {variables[gapRanked[0].cell]}</option>{options}</select></label>
      <Curve curve={pair} settings={settings} shown={shown} current={live[pair.cell]} compare/>
    </section>
  </>;
}

function Curve({ curve, settings, shown, current, compare = false }) {
  const { low, high, points, cell } = curve;
  const [hover, setHover] = useState(null);
  const index = Math.min(points.length - 1, hover ?? 0);
  const clipped = Math.max(low, Math.min(high, current));
  const nearest = points.reduce((best, point, i) => Math.abs(point.x - clipped) < Math.abs(points[best].x - clipped) ? i : best, 0);
  const point = points[hover === null ? nearest : index];
  const values = hover === null && current >= low && current <= high
    ? safeCurveValue(settings, cell, current) : point.values;
  const all = points.flatMap((sample) => sample.values);
  const bottom = Math.min(...all), top = Math.max(...all);
  const x = (value) => high === low ? 310 : 45 + (value - low) / (high - low) * 545;
  const y = (value) => 175 - (value - bottom) / (top - bottom || 1) * 145;
  const selectedX = hover === null && current >= low && current <= high ? current : point.x;
  return <>
    <svg className="curve" viewBox="0 0 620 206" aria-hidden="true">
      <path d="M45 22V175H590" fill="none" stroke="#829eac"/>
      <text x="46" y="17">{fmt(top)}</text><text x="46" y="196">{percent(low)}</text>
      <text x="590" y="196" textAnchor="end">{percent(high)}</text>
      {settings.scenarios.map((row, i) => <line key={i} x1={x(row[cell])} x2={x(row[cell])} y1="24" y2="175" stroke="#889fa6" strokeDasharray="4 5"/>)}
      {curve.crossovers.map((root) => <circle key={root} cx={x(root)}
        cy={y(calculate({ ...settings.scenarios[settings.reference], [cell]: root }, settings.alternatives, settings.modelEdits)['C' + settings.objective])}
        r="5" fill="#9c522c"/>)}
      {shown.map((slot) => <polyline key={slot} points={points.map((p) => x(p.x) + ',' + y(p.values[slots.indexOf(slot)])).join(' ')}
        fill="none" stroke={slot === 'C' ? '#087167' : '#295e7d'} strokeWidth="3"/>)}
      {selectedX >= low && selectedX <= high && <line x1={x(selectedX)} x2={x(selectedX)} y1="24" y2="175" stroke="#152d35" strokeWidth="2"/>}
    </svg>
    <p className="note">Scenario positions: {settings.scenarios.map((row) => row.name + ' ' + percent(row[cell])).join(' · ')}.</p>
    <label>{variables[cell]} curve position<input type="range" min="0" max={Math.max(1, points.length - 1)}
      value={hover === null ? nearest : index} disabled={points.length === 1}
      onChange={(event) => setHover(inputNumber(event))}/></label>
    {hover !== null && <button onClick={() => setHover(null)}>Follow exploration handle</button>}
    {hover === null && (current < low || current > high) && <p className="note">The trial value is outside this chart's scenario range. Showing the nearest range endpoint.</p>}
    {values ? <p>{percent(selectedX)}: {shown.map((slot) => slot + ' ' + fmt(values[slots.indexOf(slot)])).join(' · ')}.
      {compare && shown.length === 2 && ' D minus C: ' + fmt(values[1] - values[0]) + '.'}</p>
      : <p role="alert">The edited model is undefined at this trial position.</p>}
    {compare && <p>Sampled downside ({settings.direction === 'max' ? 'lowest' : 'highest'} objective): {shown.map((slot) =>
      slot + ' ' + fmt(curve.downside[slots.indexOf(slot)])).join(' · ')}. {settings.modelEdits && Object.keys(settings.modelEdits).length
      ? 'Crossover detection is unavailable with model edits.' : 'Verified preference crossovers: ' + (curve.crossovers.map(percent).join(', ') || 'none detected') + '.'}</p>}
  </>;
}

function safeCurveValue(settings, cell, value) {
  try {
    const exact = calculate({ ...settings.scenarios[settings.reference], [cell]: value }, settings.alternatives, settings.modelEdits);
    return slots.map((slot) => exact[slot + settings.objective]);
  } catch { return null; }
}

function Insights({ settings, result, curves }) {
  const reference = result.rows[settings.reference];
  return <section><h2>Discover Insights</h2>
    <h3>How does my decision perform under different scenarios?</h3>
    <ul>{slots.map((slot, i) => {
      const values = result.rows.map((row) => row.values[i]);
      return <li key={slot}>{decisionLabel(slot, settings)} ranges from {fmt(Math.min(...values))} to {fmt(Math.max(...values))}.</li>;
    })}</ul>
    <h3>Which variables matter most, and where are the economic boundaries?</h3>
    <ul>{slots.map((slot, i) => {
      const top = [...curves].sort((a, b) => b.impact[i] - a.impact[i])[0];
      return <li key={slot}>{slot}: {top.impact[i] ? `${variables[top.cell]} has the largest sampled range (${fmt(top.impact[i])}).` : 'No sampled objective change.'}</li>;
    })}
    {curves.filter((curve) => curve.crossovers.length).map((curve) => <li key={curve.cell}>
      {variables[curve.cell]}: {curve.crossovers.map(percent).join(', ')} at the {reference.name} reference.</li>)}</ul>
    {result.capacityBoundaries.length > 0 && <p>Demand capacity boundaries: {result.capacityBoundaries.map(percent).join(', ')}.</p>}
    <h3>Which decision performs best under different scenarios?</h3>
    <ul>{result.rows.map((row) => <li key={row.name}>{row.name}: {row.winner === 'Tie' ? 'Tie' : decisionLabel(row.winner, settings)}.</li>)}</ul>
  </section>;
}

createRoot(document.getElementById('root')).render(<App/>);
