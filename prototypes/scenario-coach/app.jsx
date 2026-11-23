import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import EngentHeader from './EngentHeader.jsx';
import logo from './engent-logo.png';
import { analyze, initialSettings, outputs, validateWorkbook, variables, workbookSizeLimit } from './model.js';
import { encodeWorkbook, openProject, serializeProject } from './project.js';
import { mockNarrative } from './advisor.js';
import './style.css';

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const percent = (value) => number.format(value * 100) + '%';
const format = (value) => number.format(value);
const label = (slot, settings) => `Column ${slot} · +${settings.alternatives[slot + '43']} machines`;
const valueOf = (event, factor = 1) => event.target.value === '' ? '' : Number(event.target.value) / factor;

function NumberField({ name, value, change, factor = 1, step = 'any' }) {
  return <label>{name}<input type="number" step={step} value={value === '' ? '' : Number((value * factor).toPrecision(12))}
    onChange={(event) => change(valueOf(event, factor))}/></label>;
}

function ProjectAction({ kind, name, disabled, onClick }) {
  return <button className="project-action" type="button" aria-label={name} disabled={disabled} onClick={onClick}>
    <span className={'project-icon project-icon-' + kind} aria-hidden="true"/>
    <span className="project-tooltip" aria-hidden="true">{name}</span>
  </button>;
}

function App() {
  const [file, setFile] = useState(null);
  const [settings, setSettings] = useState(() => structuredClone(initialSettings));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [advisor, setAdvisor] = useState(false);
  const projectPicker = useRef(null);
  const canReplace = () => !dirty || window.confirm('Discard unsaved project changes?');
  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function resetResults() { setResult(null); setAdvisor(false); }
  function edit(next) {
    setSettings(next);
    resetResults();
    setDirty(true);
    setError('');
    setStatus('Unsaved changes');
  }
  function replace(nextFile, nextSettings, unsaved, message) {
    setFile(nextFile);
    setSettings(nextSettings);
    resetResults();
    setDirty(unsaved);
    setStatus(message);
    setError('');
  }
  async function load(event, project) {
    const selected = event.target.files[0];
    event.target.value = '';
    if (!selected || !canReplace()) return;
    setBusy(true);
    setError('');
    try {
      if (project) {
        if (selected.size > 3_000_000) throw Error('Project exceeds the 3 MB local limit.');
        const saved = await openProject(await selected.text());
        replace(saved.file, saved.settings, false, 'Project opened');
      } else {
        if (selected.size > workbookSizeLimit) throw Error('Workbook exceeds the 2 MB local limit.');
        const bytes = new Uint8Array(await selected.arrayBuffer());
        await validateWorkbook(bytes);
        replace({ name: selected.name, data: encodeWorkbook(bytes) }, structuredClone(initialSettings), true, 'Verified workbook loaded');
      }
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  function save() {
    try {
      const url = URL.createObjectURL(new Blob([serializeProject(file, settings)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name.replace(/\.xlsx$/i, '') + '.scenario.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDirty(false);
      setStatus('Project download started');
      setError('');
    } catch (failure) { setError(failure.message); }
  }
  function run(event) {
    event.preventDefault();
    try {
      setResult(analyze(settings));
      setAdvisor(false);
      setStatus('Scenario calculations complete');
      setError('');
    } catch (failure) { setError(failure.message); }
  }
  function editScenario(index, key, value) {
    edit({ ...settings, scenarios: settings.scenarios.map((row, i) => i === index ? { ...row, [key]: value } : row) });
  }
  function removeScenario(index) {
    edit({ ...settings, scenarios: settings.scenarios.filter((_, i) => i !== index),
      reference: settings.reference === index ? 0 : settings.reference - Number(settings.reference > index) });
  }
  function addScenario() {
    let suffix = settings.scenarios.length + 1;
    while (settings.scenarios.some((row) => row.name.trim().toLowerCase() === `scenario ${suffix}`)) suffix++;
    edit({ ...settings, scenarios: [...settings.scenarios, { ...settings.scenarios[settings.reference], name: `Scenario ${suffix}` }] });
  }
  return <>
    <EngentHeader logoUrl={logo} pageName="Scenario Analysis Coach" status="Session unavailable"
      navigation={<a href="https://www.engentlabs.com/explore">Explore Decision Tools</a>}>
      <p>Account services are unavailable in the local preview.</p>
    </EngentHeader>
    <main>
      <h1>Scenario Analysis Coach</h1>
      <div className="toolbar" role="group" aria-label="Project controls">
        <ProjectAction kind="new" name="New Project" disabled={busy}
          onClick={() => canReplace() && replace(null, structuredClone(initialSettings), false, 'New project')}/>
        <ProjectAction kind="open" name="Open Project" disabled={busy} onClick={() => projectPicker.current.click()}/>
        <ProjectAction kind="save" name="Save Project" disabled={busy || !file} onClick={save}/>
        <input hidden ref={projectPicker} type="file" accept=".json" onChange={(event) => load(event, true)}/>
        <span role="status">{busy ? 'Reading local file…' : status}</span>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <section>
        <h2>Upload Economic Model</h2>
        <label>Verified capital planning workbook<input disabled={busy} type="file" accept=".xlsx" onChange={(event) => load(event, false)}/></label>
        <p>{file ? file.name : 'This preview supports the verified Capital planning economic model workbook.'}</p>
      </section>
      <fieldset disabled={!file || busy} className="configuration">
        <section>
          <h2>Define Variables, Decisions &amp; Objective</h2>
          <p>Mappings apply to the Capital planning economic model sheet. The two columns keep their original formula dependencies.</p>
          <div className="grid">
            {['C43', 'D43'].map((cell) => <NumberField key={cell} name={`${cell} · Additional machines`} step="1"
              value={settings.alternatives[cell]} change={(value) => edit({ ...settings, alternatives: { ...settings.alternatives, [cell]: value } })}/>)}
            <label>Primary objective (row)<select value={settings.objective} onChange={(event) =>
              edit({ ...settings, objective: event.target.value, secondary: settings.secondary.filter((key) => key !== event.target.value) })}>
              {Object.entries(outputs).map(([key, name]) => <option key={key} value={key}>{name} · {key}</option>)}
            </select></label>
            <label>Preference<select value={settings.direction} onChange={(event) => edit({ ...settings, direction: event.target.value })}>
              <option value="max">Maximize</option><option value="min">Minimize</option>
            </select></label>
          </div>
          <fieldset><legend>Secondary outputs (up to four)</legend><div className="grid checks">
            {Object.entries(outputs).filter(([key]) => key !== settings.objective).map(([key, name]) =>
              <label key={key}><input type="checkbox" checked={settings.secondary.includes(key)}
                disabled={settings.secondary.length === 4 && !settings.secondary.includes(key)}
                onChange={(event) => edit({ ...settings, secondary: event.target.checked
                  ? [...settings.secondary, key] : settings.secondary.filter((value) => value !== key) })}/>{name} · {key}</label>)}
          </div></fieldset>
          <h3>Scenarios</h3>
          {settings.scenarios.map((scenario, index) => <fieldset className="scenario" key={index}>
            <legend>{scenario.name || 'Unnamed scenario'}</legend>
            <div className="grid">
              <label>Scenario name<input value={scenario.name} maxLength={60} onChange={(event) => editScenario(index, 'name', event.target.value)}/></label>
              {Object.entries(variables).map(([key, name]) =>
                <NumberField key={key} name={`${name} (%) · ${key}`} value={scenario[key]} factor={100} change={(value) => editScenario(index, key, value)}/>)}
            </div>
            <button type="button" disabled={settings.scenarios.length === 1} onClick={() => removeScenario(index)}>Remove {scenario.name || 'scenario'}</button>
          </fieldset>)}
          <button type="button" disabled={settings.scenarios.length === 20} onClick={addScenario}>Add scenario</button>
        </section>
        <section>
          <h2>Run Scenarios &amp; Visualize</h2>
          <form onSubmit={run}>
            <div className="grid">
              <label>Sensitivity reference<select value={settings.reference} onChange={(event) => edit({ ...settings, reference: Number(event.target.value) })}>
                {settings.scenarios.map((scenario, index) => <option key={index} value={index}>{scenario.name}</option>)}
              </select></label>
              {['low', 'high'].map((key) => <NumberField key={key} name={`Demand sweep ${key} (%)`} value={settings.demandRange[key]}
                factor={100} change={(value) => edit({ ...settings, demandRange: { ...settings.demandRange, [key]: value } })}/>)}
            </div>
            <button className="primary">Run scenarios</button>
          </form>
          {result && <Comparison settings={settings} result={result}/>}
        </section>
      </fieldset>
      {result && <>
        <Insights settings={settings} result={result}/>
        <section><h2>Management Actions</h2>
          <button onClick={() => setAdvisor(true)}>Generate mock management narrative</button>
          {advisor && <div aria-live="polite"><p>Deterministic mock</p>{mockNarrative(settings, result).map(([heading, text]) =>
            <div key={heading}><h3>{heading}</h3><p>{text}</p></div>)}</div>}
        </section>
      </>}
    </main>
  </>;
}

function Comparison({ settings, result }) {
  const selected = [settings.objective, ...settings.secondary];
  const numbers = result.rows.flatMap((row) => row.values);
  const min = Math.min(0, ...numbers);
  const max = Math.max(0, ...numbers);
  const position = (value) => 100 * (value - min) / (max - min || 1);
  return <>
    <figure aria-hidden="true">
      <figcaption>{outputs[settings.objective]} · comparison by scenario</figcaption>
      {result.rows.map((row) => <div className="chart-group" key={row.name}>
        <span>{row.name}</span>
        {row.values.map((value, index) => <div className="track" key={index}>
          <div className={'bar alt' + index} style={{ left: Math.min(position(value), position(0)) + '%', width: Math.abs(position(value) - position(0)) + '%' }}/>
          <span className="chart-zero" style={{ left: position(0) + '%' }}/>
        </div>)}
      </div>)}
    </figure>
    <p className="legend"><span>{label('C', settings)}</span><span>{label('D', settings)}</span></p>
    <div className="table-wrap" role="region" aria-label="Decision comparison table" tabIndex={0}>
      <table><caption>Decision and scenario results</caption>
        <thead><tr><th scope="col">Scenario</th><th scope="col">Alternative</th>
          {selected.map((key) => <th scope="col" key={key}>{outputs[key]}</th>)}</tr></thead>
        <tbody>{result.rows.flatMap((row) => ['C', 'D'].map((slot) => <tr key={row.name + slot}>
          <th scope="row">{row.name}</th><td>{label(slot, settings)}</td>
          {selected.map((key) => <td key={key}>{format(row.cells[slot + key])}</td>)}
        </tr>))}</tbody>
      </table>
    </div>
  </>;
}

function Insights({ settings, result }) {
  const top = result.sensitivity[0];
  return <section><h2>Discover Insights</h2>
    <h3>How does my decision perform under different scenarios?</h3>
    <ul>{['C', 'D'].map((slot, index) => {
      const values = result.rows.map((row) => row.values[index]);
      return <li key={slot}>{label(slot, settings)} ranges from {format(Math.min(...values))} to {format(Math.max(...values))} in {outputs[settings.objective].toLowerCase()}.</li>;
    })}</ul>
    <h3>Which variables matter most, and where are the economic boundaries?</h3>
    <p>Holding other inputs at {settings.scenarios[settings.reference].name}, {top.impact > 0
      ? `${top.label} had the largest endpoint effect over the tested ranges.` : 'The tested endpoints produced equal objective values for each alternative.'}</p>
    <ul>{result.sensitivity.map((item) => <li key={item.cell}>{item.label} ({percent(item.from)} to {percent(item.to)}):
      largest absolute endpoint change {format(item.impact)}.</li>)}</ul>
    <p>Demand capacity boundaries: {result.capacityBoundaries.map(percent).join(', ')}. Objective equality within the demand sweep:
      {' '}{[...result.crossovers.map(percent), ...result.tieIntervals.map(([a, b]) => `${percent(a)} to ${percent(b)}`)].join(', ') || 'none'}.</p>
    <h3>Which decision performs best under different scenarios?</h3>
    <ul>{result.rows.map((row) => <li key={row.name}>{row.name}: {row.winner === 'Tie' ? 'Tie' : label(row.winner, settings)}.</li>)}</ul>
  </section>;
}

createRoot(document.getElementById('root')).render(<App/>);
