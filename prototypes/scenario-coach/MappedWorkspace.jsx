import React, { useMemo, useState } from 'react';
import { columnName } from './workbook.js';
import { addressOf, createAnalysis, keyOf } from './mapped-analysis.js';
import { checkWorkbook, editedSheets, prepareEdit } from './workbook-state.js';
import { downloadWorkbook } from './workbook-export.js';

const fmt = (value) => typeof value === 'number' ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(value)
  : value === null ? '#DIV/0!' : value ?? '';
const colors = ['#087167', '#295e7d', '#9c522c', '#633d8e', '#485c27'];

function useValidation(sheets, project) {
  return useMemo(() => {
    try {
      const workbook = checkWorkbook(sheets, project.edits);
      let analysis, mappingError;
      try { analysis = project.confirmed ? createAnalysis(workbook.engine, workbook.sheets, project.mapping) : null; }
      catch (error) { mappingError = error.message; }
      return { ...workbook, analysis, mappingError };
    } catch (error) { return { sheets: editedSheets(sheets, project.edits), workbookError: error.message }; }
  }, [sheets, project]);
}

export default function MappedWorkspace({ sheets, project, update, file, bytes }) {
  const [tab, setTab] = useState('Economic Model');
  const [sheetName, setSheetName] = useState(sheets[0].name);
  const [selection, setSelection] = useState([]);
  const [anchor, setAnchor] = useState(null);
  const [picker, setPicker] = useState(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const reference = project.reference ?? 0;
  const [trial, setTrial] = useState({});
  const [decision, setDecision] = useState(0);
  const [curveKey, setCurveKey] = useState('');
  const [narrative, setNarrative] = useState(false);
  const validation = useValidation(sheets, project);
  const { analysis, current } = validation;
  const selected = selection.at(-1);
  const sheet = validation.sheets.find((item) => item.name === sheetName);
  const selectionKeys = new Set(selection.map(keyOf));
  const setMapping = (mapping, confirmed = false) => {
    setNarrative(false); setTrial({}); setDecision(0); setError('');
    update({ ...project, mapping, confirmed, reference: 0 });
  };
  function choose(row, col, event) {
    const ref = { sheet: sheetName, cell: columnName(col) + row };
    if (event.shiftKey && anchor?.sheet === sheetName) {
      const locations = [];
      const rowLow = Math.min(row, anchor.row), rowHigh = Math.max(row, anchor.row);
      const colLow = Math.min(col, anchor.col), colHigh = Math.max(col, anchor.col);
      if ((rowHigh - rowLow + 1) * (colHigh - colLow + 1) > 500) { setError('Select up to 500 cells.'); return; }
      for (let r = rowLow; r <= rowHigh; r++) for (let c = colLow; c <= colHigh; c++)
        locations.push({ sheet: sheetName, cell: columnName(c) + r });
      setSelection(locations);
    } else if (event.ctrlKey || event.metaKey) {
      if (!selectionKeys.has(keyOf(ref)) && selection.length >= 500) { setError('Select up to 500 cells.'); return; }
      setSelection(selectionKeys.has(keyOf(ref)) ? selection.filter((item) => keyOf(item) !== keyOf(ref)) : [...selection, ref]);
    } else setSelection([ref]);
    if (!event.shiftKey) setAnchor({ sheet: sheetName, row, col });
    setEdit(null);
  }
  const resolve = (ref) => !ref ? undefined : current ? current.get(ref)
    : validation.sheets.find(({ name }) => name === ref.sheet)?.cells[ref.cell]?.value;
  const selectedCell = selected && validation.sheets.find(({ name }) => name === selected.sheet)?.cells[selected.cell];
  const request = (title, apply, { multiple = false } = {}) => {
    setTab('Economic Model'); setPicker({ title, apply, multiple }); setError('');
  };
  function applySelection() {
    if (!selection.length || !picker.multiple && selection.length !== 1) {
      setError(picker.multiple ? 'Select workbook cells.' : 'Select one workbook cell.'); return;
    }
    try { picker.apply(selection); setPicker(null); setError(''); }
    catch (failure) { setError(failure.message); }
  }
  function applyEdit(event) {
    event.preventDefault();
    if (!selected || edit === null) return;
    const edits = [...project.edits.filter((item) => keyOf(item) !== keyOf(selected)), prepareEdit(selected, edit)];
    try {
      checkWorkbook(sheets, edits);
      update({ ...project, edits });
      setNarrative(false);
      setEdit(null);
      setError('');
    } catch (failure) { setError(failure.message); }
  }
  function confirm() {
    try {
      if (!validation.engine) throw Error(validation.workbookError);
      createAnalysis(validation.engine, validation.sheets, project.mapping);
      setMapping(project.mapping, true);
      setTab('Scenario Results');
    } catch (failure) { setError(failure.message); }
  }
  async function exportModel(includeResults) {
    try {
      if (!current) throw Error(validation.workbookError);
      if (includeResults && !analysis) throw Error('Confirm a valid analysis setup before exporting results.');
      await downloadWorkbook(bytes, project.edits, validation, includeResults ? analysis : null, reference, file.name);
      setError('');
    } catch (failure) { setError(failure.message); }
  }
  const mapping = project.mapping;
  const bind = (title, ref, change) => <MappingCell refValue={ref} resolve={resolve} select={() =>
    request(title, ([picked]) => change(picked))} remove={ref ? () => change(null) : undefined}/>;
  const pickOutput = (title, output, change) => <div>
    {output.cells.map((cell) => <span className="mapping-reference" key={keyOf(cell)}>{fmt(resolve(cell))} <small>{addressOf(cell)}</small></span>)}
    <button onClick={() => request(title, (refs) => change({ ...output, cells: refs }), { multiple: true })}>Map outputs</button>
    {bind('Output label', output.label, (ref) => change({ ...output, label: ref }))}
  </div>;
  function addScenario() {
    request('Scenario source cells in variable row order', (refs) => {
      const scenarios = [...mapping.scenarios];
      const variableKeys = mapping.variables.filter(({ input }) => {
        const item = validation.sheets.find(({ name }) => name === input.sheet)?.cells[input.cell];
        return item?.formula === undefined;
      }).map(({ input }) => keyOf(input));
      const grouped = groupScenarios(refs, variableKeys, resolve);
      if (scenarios.length + grouped.length > 20) throw Error('Map up to 20 scenarios.');
      scenarios.push(...grouped);
      setMapping({ ...mapping, scenarios });
    }, { multiple: true });
  }
  function changeItem(category, index, item) {
    setMapping({ ...mapping, [category]: mapping[category].map((prior, i) => i === index ? item : prior) });
  }
  function removeInput(category, index) {
    const key = keyOf(mapping[category][index].input);
    const related = category === 'variables' ? 'scenarios' : 'alternatives';
    setMapping({ ...mapping, [category]: mapping[category].filter((_, i) => i !== index),
      [related]: mapping[related].map((item) => ({ ...item,
        sources: Object.fromEntries(Object.entries(item.sources).filter(([name]) => name !== key)) })) });
  }
  function replaceInput(category, index, input) {
    if (!input) { removeInput(category, index); return; }
    if (!Number.isFinite(resolve(input))) throw Error('Select a numerical workbook cell.');
    const before = mapping[category][index], original = keyOf(before.input), nextKey = keyOf(input);
    if (original === nextKey) return;
    if (mapping[category].some((entry) => keyOf(entry.input) === nextKey)) throw Error('This input is already mapped.');
    const related = category === 'variables' ? 'scenarios' : 'alternatives';
    setMapping({ ...mapping, [category]: mapping[category].map((entry, i) => i === index ? { ...before, input } : entry),
      [related]: mapping[related].map((entry) => ({ ...entry, sources: Object.fromEntries(
        Object.entries(entry.sources).map(([key, ref]) => [key === original ? nextKey : key, ref])) })) });
  }
  function addInputs(category) {
    request(category === 'variables' ? 'Variable model cells' : 'Decision input cells', (refs) => {
      if (refs.some((ref) => !Number.isFinite(resolve(ref)))) throw Error('Select numerical workbook cells.');
      const known = new Set(mapping[category].map(({ input }) => keyOf(input)));
      const next = [...mapping[category], ...refs.filter((ref) => !known.has(keyOf(ref))).map((input) => ({ input, label: null }))];
      if (next.length > 12) throw Error('Map up to 12 inputs in this category.');
      setMapping({ ...mapping, [category]: next });
    }, { multiple: true });
  }
  let live, curves, viewError;
  try {
    if (analysis) {
      const scenario = analysis.scenarios[Math.min(reference, analysis.scenarios.length - 1)];
      live = analysis.evaluate(scenario.values, analysis.alternatives[Math.min(decision, analysis.alternatives.length - 1)], trial);
      if (tab === 'Sensitivity' || tab === 'Decision Comparison') curves = analysis.curves(reference, tab === 'Decision Comparison');
    }
  } catch (failure) { viewError = failure.message; }
  const editedExtent = Object.keys(sheet.cells).reduce((extent, cell) => {
    const [, letters, number] = /^([A-Z]+)(\d+)$/.exec(cell);
    const col = [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
    return [Math.max(extent[0], Number(number)), Math.max(extent[1], col)];
  }, [1, 1]);
  const rowCount = Math.min(250, Math.max(editedExtent[0] + 2, 30));
  const colCount = Math.min(40, Math.max(editedExtent[1] + 2, 12));

  return <div className="workbench mapped-workspace">
    <div>
      <section>
        <h2>Analysis configuration</h2>
        <p className="note">{project.confirmed ? 'User-confirmed mappings' : 'Provisional mappings · confirm before analysis'}</p>
        {validation.workbookError && <p className="error" role="alert">{validation.workbookError}</p>}
        {(error || validation.mappingError || viewError) && <p className="error" role="alert">{error || validation.mappingError || viewError}</p>}
        <details open><summary>Uncertain Variables &amp; Scenarios</summary>
          <div className="mapping-heading"><button disabled={mapping.scenarios.length >= 20} onClick={addScenario}>+ Scenario</button></div>
          <div className="table-wrap"><table><thead><tr><th>Variable</th>{mapping.scenarios.map((scenario, i) =>
            <th key={i}>{scenario.name ? fmt(resolve(scenario.name)) : 'Scenario ' + (i + 1)}
              {bind('Scenario name', scenario.name, (name) => changeItem('scenarios', i, { ...scenario, name }))}
              <button onClick={() => setMapping({ ...mapping, scenarios: mapping.scenarios.filter((_, index) => index !== i) })}>Remove scenario</button>
            </th>)}</tr></thead><tbody>{mapping.variables.map((variable, i) => <tr key={keyOf(variable.input)}><th scope="row">
              {fmt(resolve(variable.label)) || addressOf(variable.input)}
              {bind('Variable input', variable.input, (input) => replaceInput('variables', i, input))}
              {bind('Variable label', variable.label, (label) => changeItem('variables', i, { ...variable, label }))}
              {variable.reason && !project.confirmed && <small className="mapping-reason" title={variable.reason}>{variable.reason}</small>}</th>
              {mapping.scenarios.map((scenario, j) => <td key={j}>{validation.sheets.find(({ name }) => name === variable.input.sheet)?.cells[variable.input.cell]?.formula !== undefined
                ? 'Calculated indicator' : bind('Scenario assumption', scenario.sources[keyOf(variable.input)], (ref) =>
                  changeItem('scenarios', j, { ...scenario, sources: { ...scenario.sources, [keyOf(variable.input)]: ref } }))}</td>)}
            </tr>)}</tbody></table></div>
          <button onClick={() => addInputs('variables')}>+ Variable</button>
        </details>
        <details open><summary>Decisions</summary>
          <div className="table-wrap"><table><thead><tr><th>Decision input</th>{mapping.alternatives.map((alternative, i) =>
            <th key={i}>Decision {i + 1}{bind('Alternative label', alternative.name, (name) => changeItem('alternatives', i, { ...alternative, name }))}
              <label>Output slot<select value={alternative.slot} onChange={(event) =>
                changeItem('alternatives', i, { ...alternative, slot: Number(event.target.value) })}>
                {Array.from({ length: Math.max(1, mapping.objective.cells.length) }, (_, slot) =>
                  <option key={slot} value={slot}>{slot + 1}</option>)}</select></label>
              <button onClick={() => setMapping({ ...mapping, alternatives: mapping.alternatives.filter((_, index) => index !== i) })}>Remove alternative</button>
            </th>)}</tr></thead><tbody>{mapping.inputs.map((input, i) => <tr key={keyOf(input.input)}><th scope="row">
              {fmt(resolve(input.label)) || addressOf(input.input)}
              {bind('Decision input', input.input, (ref) => replaceInput('inputs', i, ref))}
              {bind('Decision label', input.label, (label) => changeItem('inputs', i, { ...input, label }))}
              {input.reason && !project.confirmed && <small className="mapping-reason" title={input.reason}>{input.reason}</small>}</th>
              {mapping.alternatives.map((alternative, j) => <td key={j}>{bind('Decision value', alternative.sources[keyOf(input.input)],
                (ref) => changeItem('alternatives', j, { ...alternative, sources: { ...alternative.sources, [keyOf(input.input)]: ref } }))}</td>)}</tr>)}</tbody></table></div>
          <button onClick={() => addInputs('inputs')}>+ Decision input</button>{' '}
          <button disabled={mapping.alternatives.length >= 10}
            onClick={() => setMapping({ ...mapping, alternatives: [...mapping.alternatives, { name: null, slot: 0, sources: {} }] })}>+ Alternative</button>
        </details>
        <details open><summary>Objectives &amp; Outputs</summary>
          <div className="table-wrap"><table><tbody>
            <tr><th>Primary objective</th><td>{pickOutput('Primary output cells', mapping.objective, (objective) => setMapping({ ...mapping, objective }))}</td></tr>
            {mapping.secondary.map((output, i) => <tr key={i}><th>Secondary output {i + 1}</th><td>
              {pickOutput('Secondary output cells', output, (item) => changeItem('secondary', i, item))}
              <button onClick={() => setMapping({ ...mapping, secondary: mapping.secondary.filter((_, index) => index !== i) })}>Remove output</button>
            </td></tr>)}
          </tbody></table></div>
          <button disabled={mapping.secondary.length >= 5}
            onClick={() => setMapping({ ...mapping, secondary: [...mapping.secondary, { label: null, cells: [] }] })}>+ Output</button>
          <label>Preference<select value={mapping.direction} onChange={(event) => setMapping({ ...mapping, direction: event.target.value })}>
            <option value="max">Maximize</option><option value="min">Minimize</option>
          </select></label>
        </details>
          <button className="primary" disabled={!validation.engine} onClick={confirm}>Use Suggested Setup</button>
      </section>
      {analysis && <section><h2>What-If Analysis</h2>
        <label>Load scenario<select value={reference} onChange={(event) => {
          update({ ...project, reference: Number(event.target.value) }); setTrial({}); setNarrative(false);
        }}>
          {analysis.scenarios.map(({ title }, i) => <option key={i} value={i}>{title}</option>)}</select></label>
        <label>Explore decision<select value={decision} onChange={(event) => { setDecision(Number(event.target.value)); setTrial({}); }}>
          {analysis.alternatives.map(({ title }, i) => <option key={i} value={i}>{title}</option>)}</select></label>
        {analysis.variables.filter(({ indicator }) => !indicator).map((variable) => <Trial key={variable.key}
          variable={variable} values={analysis.scenarios.map(({ title, values }) => [title, values[variable.key]])}
          value={trial[variable.key] ?? analysis.scenarios[reference].values[variable.key]} change={(value) => setTrial({ ...trial, [variable.key]: value })}/>)}
        {analysis.inputs.filter((input) => Object.hasOwn(analysis.alternatives[decision].values, input.key)).map((input) => {
          const values = analysis.alternatives.flatMap((alt) => Object.hasOwn(alt.values, input.key) ? [[alt.title, alt.values[input.key]]] : []);
          const original = analysis.alternatives[decision].values[input.key];
          return <Trial key={input.key} variable={input} values={values} step={values.every(([, value]) => Number.isInteger(value)) ? 1 : 'any'}
            value={trial[input.key] ?? original} change={(value) => setTrial({ ...trial, [input.key]: value })}/>;
        })}
        {live && <p>Live {analysis.measures[0].title}: <strong>{fmt(live.values[0])}</strong></p>}
      </section>}
    </div>
    <div className="output-panel">
      <section>
        <div className="view-switch" role="group" aria-label="Workbook views">
          {['Economic Model', 'Scenario Results', 'Sensitivity', 'Decision Comparison'].map((view) =>
            <button key={view} disabled={view !== 'Economic Model' && !analysis} aria-pressed={tab === view}
              onClick={() => { setTab(view); setCurveKey(''); }}>{view}</button>)}
        </div>
        <div className="view-switch export-actions">
          <button disabled={!current} onClick={() => exportModel(false)}>Export Excel Model</button>
          <button disabled={!analysis} onClick={() => exportModel(true)}>Export Complete Analysis</button>
        </div>
        {picker && <div className="mapping-picker"><p>{picker.title}. {picker.multiple ? 'Use Shift+Click for a range or Ctrl+Click for separate cells.' : 'Select one cell.'}</p>
          <p>{selection.map(addressOf).join(', ') || 'No cells selected'}</p>
          <button onClick={applySelection}>Apply selected mapping</button>{' '}
          <button onClick={() => setPicker(null)}>Cancel selection</button></div>}
        {tab === 'Economic Model' && <>
          <label>Worksheet<select aria-label="Worksheet" value={sheetName} onChange={(event) => { setSheetName(event.target.value); setEdit(null); }}>
            {validation.sheets.map(({ name }) => <option key={name}>{name}</option>)}</select></label>
          <form className="formula-bar" onSubmit={applyEdit}><label>{selected ? addressOf(selected) : 'Cell'} · Formula / value
            <input disabled={!selected || selection.length !== 1 || Boolean(picker)} value={edit ?? (selectedCell?.formula !== undefined
              ? '=' + selectedCell.formula.replace(/^=/, '') : selectedCell?.value ?? '')} onChange={(event) => setEdit(event.target.value)}/></label>
            <button disabled={edit === null || Boolean(picker)}>Apply model edit</button>
          </form>
          <div className="sheet-scroll" role="region" aria-label="Worksheet cells" tabIndex={0}>
            <table className="sheet-grid"><thead><tr><th>Row</th>{Array.from({ length: colCount }, (_, i) =>
              <th scope="col" key={i}>{columnName(i + 1)}</th>)}</tr></thead>
              <tbody>{Array.from({ length: rowCount }, (_, row) => <tr key={row}><th scope="row">{row + 1}</th>
                {Array.from({ length: colCount }, (_, col) => {
                  const cell = columnName(col + 1) + (row + 1), ref = { sheet: sheetName, cell };
                  const value = fmt(resolve(ref));
                  return <td key={col}><button aria-label={cell + (value ? ' ' + value : '')} data-cell={cell}
                    tabIndex={selected?.sheet === sheetName ? selected.cell === cell ? 0 : -1 : cell === 'A1' ? 0 : -1}
                    aria-pressed={selectionKeys.has(keyOf(ref))} onClick={(event) => choose(row + 1, col + 1, event)}
                    onKeyDown={(event) => {
                      const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
                      if (!step) return;
                      const r = row + 1 + step[0], c = col + 1 + step[1];
                      if (r < 1 || r > rowCount || c < 1 || c > colCount) return;
                      event.preventDefault();
                      choose(r, c, event);
                      event.currentTarget.closest('table').querySelector('[data-cell="' + columnName(c) + r + '"]')?.focus();
                    }}>{value}</button></td>;
                })}</tr>)}</tbody>
            </table>
          </div>
        </>}
        {tab === 'Scenario Results' && analysis && <Results analysis={analysis}/>}
        {curves && <CurveView curves={curves} analysis={analysis} scope={tab} selected={curveKey} change={setCurveKey}
          reference={reference} trial={trial}/>}
      </section>
      {analysis && tab === 'Scenario Results' && <section><h2>Discover Insights</h2>
        <h3>How does my decision perform under different scenarios?</h3>
        {analysis.alternatives.map((alternative, i) => {
          const values = analysis.rows.map((row) => row.entries[i].values[0]);
          return <p key={i}>{alternative.title}: {fmt(Math.min(...values))} to {fmt(Math.max(...values))}.</p>;
        })}
        <h3>Which variables matter most, and where are the economic boundaries?</h3>
        <BoundarySummary analysis={analysis} reference={reference}/>
        <h3>Which decision performs best under different scenarios?</h3>
        {analysis.rows.map(({ scenario, preferred }, i) => <p key={i}>{scenario.title}: {preferred.map((index) => analysis.alternatives[index].title).join(' / ')}.</p>)}
        <h2>Management Actions</h2>
        <button onClick={() => setNarrative(true)}>Generate mock management narrative</button>
        {narrative && <Narrative analysis={analysis} reference={reference}/>}
      </section>}
    </div>
  </div>;
}

function groupScenarios(refs, keys, resolve) {
  const groups = new Map();
  for (const ref of refs) {
    const column = ref.cell.match(/^[A-Z]+/)[0], key = ref.sheet + '!' + column;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(ref);
  }
  return [...groups.values()].map((group) => {
    const values = group.filter((ref) => Number.isFinite(resolve(ref)));
    const names = group.filter((ref) => typeof resolve(ref) === 'string' && resolve(ref).trim());
    if (!values.length || values.length !== keys.length || names.length > 1) {
      if (refs.length === 1) return { name: names[0] ?? null, sources: values.length && keys.length ? { [keys[0]]: values[0] } : {} };
      throw Error('Select one value per variable per scenario column, with at most one name cell. Map ambiguous values individually.');
    }
    return { name: names[0] ?? null, sources: Object.fromEntries(keys.map((key, index) => [key, values[index]])) };
  });
}

function MappingCell({ refValue, select, remove, resolve }) {
  return <div className="mapped-cell">
    <button onClick={select} title={addressOf(refValue)}>{refValue ? fmt(resolve(refValue)) || 'Empty' : 'Map cell'}
      {refValue && <small>{refValue.cell} · {refValue.sheet}</small>}</button>
    {remove && <button className="remove-mapping" onClick={remove} aria-label={'Remove mapping for ' + addressOf(refValue)}>×</button>}
  </div>;
}

function Trial({ variable, values, value, change, step = 'any' }) {
  const low = Math.min(...values.map(([, value]) => value)), high = Math.max(...values.map(([, value]) => value));
  const [draft, setDraft] = useState(null);
  return <div className="uncertainty"><strong>{variable.title}</strong>
    <div className="range-track">
      {values.map(([name, point], index) => <span key={index} className="scenario-marker" title={name + ' ' + fmt(point)}
        style={{ left: (low === high ? 50 : (point - low) / (high - low) * 100) + '%' }}/>)}
      <input type="range" className="trial-slider" aria-label={variable.title + ' slider'} min={low} max={high}
        step={step} disabled={low === high} value={Math.max(low, Math.min(high, value))}
        onChange={(event) => change(Number(event.target.value))}/>
    </div>
    <label>Trial value<input type="number" step={step} value={draft ?? value} onChange={(event) => setDraft(event.target.value)}
      onBlur={() => { if (draft !== null && draft !== '' && Number.isFinite(Number(draft)) && (step !== 1 || Number.isInteger(Number(draft)))) change(Number(draft)); setDraft(null); }}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}/></label>
    <p className="note">{values.map(([name, point]) => name + ' ' + fmt(point)).join(' · ')}</p>
  </div>;
}

function Results({ analysis }) {
  const all = analysis.rows.flatMap(({ entries }) => entries.map(({ values }) => values[0]));
  const low = Math.min(0, ...all), high = Math.max(0, ...all);
  const x = (value) => (value - low) / (high - low || 1) * 100;
  return <><h2>Scenario Results</h2><figure aria-hidden="true">{analysis.rows.map(({ scenario, entries, preferred }, i) =>
    <div key={i} className="chart-group">{scenario.title}{entries.map(({ values }, j) => <div className="track" key={j}>
      <div className={'bar' + (preferred.includes(j) ? ' best-bar' : '')} style={{ background: colors[j % colors.length],
        left: Math.min(x(values[0]), x(0)) + '%', width: Math.abs(x(values[0]) - x(0)) + '%' }}/></div>)}</div>)}</figure>
    <div className="table-wrap"><table><thead><tr><th>Scenario</th><th>Decision</th>
      {analysis.measures.map(({ title }, i) => <th key={i}>{title}</th>)}
      {analysis.variables.filter(({ indicator }) => indicator).map(({ title, key }) => <th key={key}>{title}</th>)}<th>Preference</th></tr></thead>
      <tbody>{analysis.rows.flatMap(({ scenario, entries, preferred }, i) => entries.map(({ values, indicators }, j) =>
        <tr key={i + '-' + j} className={preferred.includes(j) ? 'preferred' : ''}><th scope="row">{scenario.title}</th><td>{analysis.alternatives[j].title}</td>
          {values.map((value, k) => <td key={k}>{fmt(value)}</td>)}{Object.entries(indicators).map(([key, value]) => <td key={key}>{fmt(value)}</td>)}
          <td>{preferred.includes(j) ? preferred.length > 1 ? 'Tie' : 'Preferred' : '—'}</td></tr>))}</tbody></table></div></>;
}

function CurveView({ curves, analysis, scope, selected, change, reference, trial }) {
  const curve = curves.find(({ variable }) => variable.key === selected) ?? curves[0];
  if (!curve) return <p>No mapped controllable uncertainty variables.</p>;
  const values = curve.points.flatMap(({ values }) => values);
  const min = Math.min(...values), max = Math.max(...values);
  const x = (value) => 42 + (value - curve.low) / (curve.high - curve.low || 1) * 530;
  const y = (value) => 170 - (value - min) / (max - min || 1) * 140;
  const position = trial[curve.variable.key] ?? analysis.scenarios[reference].values[curve.variable.key];
  let current;
  try {
    const assumptions = { ...analysis.scenarios[reference].values, [curve.variable.key]: position };
    current = analysis.alternatives.map((alternative) => analysis.evaluate(assumptions, alternative).values[0]);
  } catch { current = null; }
  return <><h2>{scope}</h2><p>Other inputs are held at {analysis.scenarios[reference].title}. Suggested sweep: {curves[0].variable.title}
    {' '}by largest sampled {scope === 'Sensitivity' ? 'objective range' : 'change in decision advantage'}.</p>
    <label>Sweep variable<select value={curve.variable.key} onChange={(event) => change(event.target.value)}>
      {curves.map(({ variable }) => <option key={variable.key} value={variable.key}>{variable.title}</option>)}</select></label>
    <svg className="curve" viewBox="0 0 600 205" role="img" aria-label={'Objective curves for ' + curve.variable.title}>
      <path d="M42 25V170H572" fill="none" stroke="#829eac"/>
      {analysis.scenarios.map((scenario, i) => {
        const at = x(scenario.values[curve.variable.key]);
        return <line key={i} x1={at} x2={at} y1="25" y2="170" stroke="#889fa6" strokeDasharray="4 5"/>;
      })}
      {position >= curve.low && position <= curve.high && <line x1={x(position)} x2={x(position)} y1="25" y2="170" stroke="#152d35"/>}
      {analysis.alternatives.map((_, i) => <polyline key={i} fill="none" stroke={colors[i % colors.length]} strokeWidth="3"
        points={curve.points.map(({ x: value, values }) => x(value) + ',' + y(values[i])).join(' ')}/>)}
      <text x="42" y="192">{fmt(curve.low)}</text><text x="573" y="192" textAnchor="end">{fmt(curve.high)}</text>
    </svg>
    {current && <p>At {fmt(position)}: {analysis.alternatives.map(({ title }, i) => title + ' ' + fmt(current[i])).join(' · ')}.
      {scope === 'Decision Comparison' && current.length === 2 && ' Decision 2 minus Decision 1: ' + fmt(current[1] - current[0]) + '.'}</p>}
    <p>{analysis.alternatives.map(({ title }, i) => title + ' sampled downside ' + fmt(curve.downside[i])).join(' · ')}.</p>
    <p>Boundary indication: {crossingIntervals(curve).join(' · ') || 'No sampled preference reversal'}.</p>
  </>;
}

function crossingIntervals(curve) {
  const found = [];
  if (curve.points[0].values.length !== 2) return found;
  let previous;
  for (const point of curve.points) {
    const diff = point.values[0] - point.values[1];
    if (Math.abs(diff) < 1e-8) continue;
    if (previous && Math.sign(previous.diff) !== Math.sign(diff)) found.push(fmt(previous.x) + '–' + fmt(point.x));
    previous = { x: point.x, diff };
  }
  return found;
}

function BoundarySummary({ analysis, reference }) {
  try {
    const strongest = analysis.curves(reference, true)[0];
    return <p>{strongest ? strongest.variable.title + ' produced the largest sampled change in the decision gap. ' +
      (crossingIntervals(strongest).length ? 'Preference reversal brackets: ' + crossingIntervals(strongest).join(', ') + '.'
        : 'No preference reversal was detected in its sampled range.') : 'No controllable uncertainty variable is mapped.'}</p>;
  } catch (error) { return <p>{error.message}</p>; }
}

function Narrative({ analysis, reference }) {
  const row = analysis.rows[reference];
  return <div aria-live="polite">
    <h3>Objectives</h3><p>Use {analysis.measures[0].title} to compare decisions against the management objective.</p>
    <h3>Analysis</h3><p>Under {row.scenario.title}, the preferred outcome is from {row.preferred.map((index) => analysis.alternatives[index].title).join(' / ')}.
      Review the lower and upper scenario outcomes for each alternative before accepting the downside.</p>
    <h3>Human Judgment</h3><p>Revisit the decision if an assumption moves toward a preference reversal. A staged commitment is a possibility that requires further model analysis.</p>
  </div>;
}
