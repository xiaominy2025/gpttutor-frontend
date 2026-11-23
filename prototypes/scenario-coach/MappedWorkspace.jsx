import React, { useMemo, useState } from 'react';
import { columnName } from './workbook.js';
import { addressOf, createAnalysis, keyOf } from './mapped-analysis.js';
import { checkWorkbook, editedSheets, prepareEdit } from './workbook-state.js';
import { downloadWorkbook } from './workbook-export.js';
import IconAction, { Glyph } from './IconAction.jsx';
import { addAlternative, decisionRows, removeAlternative } from './decision-mapping.js';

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
  const request = (title, apply, { multiple = false, clear } = {}) => {
    setTab('Economic Model'); setPicker({ title, apply, multiple, clear }); setError('');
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
  const rows = decisionRows(mapping, resolve);
  const measures = [mapping.objective, ...mapping.secondary];
  const separate = measures.some(({ cells, paired }) => paired || cells.length > 1);
  const scenarioName = (scenario, i) => fmt(resolve(scenario.name)) || 'Scenario ' + (i + 1);
  const alternativeName = (item, i) => fmt(resolve(item.name)) || 'Decision ' + (i + 1);
  const bind = (title, ref, change, display, { required = false, iconOnly = false } = {}) =>
    <MappingCell title={title} refValue={ref} display={display ?? (ref ? displayedCell(ref) : undefined)} iconOnly={iconOnly} select={() =>
      request(title, ([picked]) => change(picked), { clear: ref && !required ? () => change(null) : undefined })}/>;
  const pickOutput = (output, change, slot) => {
    const paired = output.paired || output.cells.length > 1;
    const ref = output.cells[slot];
    const set = (picked) => {
      const cells = Array.from({ length: Math.max(output.cells.length, slot + 1) }, (_, i) => output.cells[i] ?? null);
      cells[slot] = picked;
      change({ ...output, paired, cells });
    };
    return <MappingCell title="Map outputs" refValue={ref} display={ref?.cell} hideRef select={() => request('Output cell or range', (refs) => {
      if (refs.length === 1) set(refs[0]);
      else change({ ...output, paired: true, cells: refs });
    }, { clear: ref ? () => set(null) : undefined, multiple: true })}/>;
  };
  function displayedCell(ref) {
    const value = resolve(ref);
    const format = validation.sheets.find(({ name }) => name === ref.sheet)?.cells[ref.cell]?.format;
    return typeof value === 'number' && format?.includes('%') ? fmt(value * 100) + '%' : fmt(value);
  }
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
  function removeInput(category, indexes) {
    const keys = new Set(indexes.map((index) => keyOf(mapping[category][index].input)));
    const related = category === 'variables' ? 'scenarios' : 'alternatives';
    setMapping({ ...mapping, [category]: mapping[category].filter((_, i) => !indexes.includes(i)),
      [related]: mapping[related].map((item) => ({ ...item,
        sources: Object.fromEntries(Object.entries(item.sources).filter(([name]) => !keys.has(name))) })) });
  }
  function replaceInput(category, index, input) {
    if (!input) { removeInput(category, [index]); return; }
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
          <div className="mapping-heading"><IconAction icon="plus" label="Add scenario" disabled={mapping.scenarios.length >= 20} onClick={addScenario}/></div>
          <div className="table-wrap"><table className="mapping-table" aria-label="Uncertain Variables and Scenarios">
            <thead><tr><th scope="col">Variable</th>{mapping.scenarios.map((scenario, i) =>
              <th scope="col" key={i}><div className="mapping-slot">
                {bind('Map scenario name', scenario.name, (name) => changeItem('scenarios', i, { ...scenario, name }), scenarioName(scenario, i))}
                <IconAction icon="trash" label={'Remove scenario ' + scenarioName(scenario, i)}
                  onClick={() => setMapping({ ...mapping, scenarios: mapping.scenarios.filter((_, index) => index !== i) })}/>
              </div></th>)}</tr></thead>
            <tbody>{mapping.variables.map((variable, i) => {
              const title = fmt(resolve(variable.label)) || variable.input.cell;
              const indicator = validation.sheets.find(({ name }) => name === variable.input.sheet)?.cells[variable.input.cell]?.formula !== undefined;
              return <tr key={keyOf(variable.input)}><th scope="row"><div className="mapping-slot">
                {bind('Map variable input for ' + title, variable.input, (input) => replaceInput('variables', i, input), title, { required: true })}
                {bind('Map variable label for ' + title, variable.label, (label) => changeItem('variables', i, { ...variable, label }), null, { iconOnly: true })}
                <IconAction icon="trash" label={'Remove variable ' + title} onClick={() => removeInput('variables', [i])}/>
              </div></th>
              {mapping.scenarios.map((scenario, j) => <td key={j}>{indicator ? 'Calculated' : bind(
                'Map ' + title + ' for ' + scenarioName(scenario, j),
                scenario.sources[keyOf(variable.input)], (ref) => changeItem('scenarios', j, { ...scenario,
                  sources: { ...scenario.sources, [keyOf(variable.input)]: ref } }))}</td>)}</tr>;
            })}</tbody>
          </table></div>
          <IconAction icon="plus" label="Add variable" onClick={() => addInputs('variables')}/>
        </details>
        <details open><summary>Decisions</summary>
          <div className="mapping-heading"><IconAction icon="plus" label="Add alternative" disabled={mapping.alternatives.length >= 10}
            onClick={() => setMapping(addAlternative(mapping))}/></div>
          <div className="table-wrap"><table className="mapping-table" aria-label="Decision Variables and Alternatives"><thead><tr>
            <th scope="col">Decision variable</th>{mapping.alternatives.map((alternative, i) => <th scope="col" key={i}><div className="mapping-slot">
              {bind('Map alternative name', alternative.name, (name) => changeItem('alternatives', i, { ...alternative, name }), alternativeName(alternative, i))}
              <IconAction icon="trash" label={'Remove alternative ' + alternativeName(alternative, i)} onClick={() => {
                const next = removeAlternative(mapping, i);
                const obsolete = new Set(rows.filter((row) => row.indices.length > 1).flatMap((row) =>
                  row.indices.filter((index) => {
                    const key = keyOf(mapping.inputs[index].input);
                    return mapping.alternatives[i].sources[key] && !next.alternatives.some((item) => item.sources[key]);
                  })));
                setMapping({ ...next, inputs: next.inputs.filter((_, index) => !obsolete.has(index)) });
              }}/>
            </div></th>)}</tr></thead><tbody>
            {rows.map(({ indices }) => {
              const i = indices[0], input = mapping.inputs[i];
              const title = fmt(resolve(input.label)) || input.input.cell;
              return <tr key={keyOf(input.input)}><th scope="row"><div className="mapping-slot">
                {bind('Map decision input for ' + title, input.input, (ref) => replaceInput('inputs', i, ref), title, { required: true })}
                {bind('Map decision label for ' + title, input.label, (label) =>
                  setMapping({ ...mapping, inputs: mapping.inputs.map((item, index) =>
                    indices.includes(index) ? { ...item, label } : item) }), null, { iconOnly: true })}
                <IconAction icon="trash" label={'Remove decision variable ' + title} onClick={() => removeInput('inputs', indices)}/>
              </div></th>
              {mapping.alternatives.map((alternative, j) => {
                const target = indices.map((index) => mapping.inputs[index]).find((item) => alternative.sources[keyOf(item.input)]) ?? input;
                const key = keyOf(target.input), value = alternative.sources[key];
                return <td key={j}>{bind('Map ' + title + ' for ' + alternativeName(alternative, j), value, (ref) =>
                  changeItem('alternatives', j, { ...alternative, sources: { ...alternative.sources, [key]: ref } }))}</td>;
              })}</tr>;
            })}
          </tbody></table></div>
          <IconAction icon="plus" label="Add decision variable" onClick={() => addInputs('inputs')}/>
        </details>
        <details open><summary>Objectives &amp; Outputs</summary>
          <div className="mapping-heading"><IconAction icon="plus" label="Add output" disabled={mapping.secondary.length >= 5}
            onClick={() => setMapping({ ...mapping, secondary: [...mapping.secondary, { label: null, cells: [] }] })}/></div>
          <div className="table-wrap"><table className="mapping-table" aria-label="Objectives and Outputs">
            <thead><tr><th scope="col">Economic output</th>
              {separate && mapping.alternatives.length ? mapping.alternatives.map((alt, i) => <th scope="col" key={i}>{alternativeName(alt, i)}</th>)
                : <th scope="col">Output cell</th>}<th scope="col">Role</th></tr></thead>
            <tbody>{measures.map((output, i) => {
              const title = fmt(resolve(output.label)) || (i ? 'Output ' + i : 'Primary objective');
              const change = (item) => i ? changeItem('secondary', i - 1, item) : setMapping({ ...mapping, objective: item });
              return <tr key={i}><th scope="row">{bind('Map label for ' + title, output.label,
                (label) => change({ ...output, label }), title)}</th>
                {separate && mapping.alternatives.length && (output.paired || output.cells.length > 1)
                  ? mapping.alternatives.map((alt, index) => <td key={index}>{pickOutput(output, change, alt.slot)}</td>)
                  : <td colSpan={separate ? Math.max(1, mapping.alternatives.length) : 1}>{pickOutput(output, change, 0)}</td>}
                <td><div className="mapping-slot">{i ? 'Secondary' : 'Primary'}
                  {i > 0 && <IconAction icon="trash" label={'Remove output ' + title}
                    onClick={() => setMapping({ ...mapping, secondary: mapping.secondary.filter((_, index) => index !== i - 1) })}/>}
                </div></td>
              </tr>;
            })}</tbody>
          </table></div>
          <label>Preference<select value={mapping.direction} onChange={(event) => setMapping({ ...mapping, direction: event.target.value })}>
            <option value="max">Maximize</option><option value="min">Minimize</option>
          </select></label>
        </details>
        {!project.confirmed && <IconAction icon="play" label="Use Suggested Setup" disabled={!validation.engine} onClick={confirm}>Use Suggested Setup</IconAction>}
      </section>
      {analysis && <section><div className="mapping-heading exploration-heading"><h2>What-If Analysis</h2>
        <IconAction icon="reset" label="Reset exploration" disabled={!Object.keys(trial).length} onClick={() => setTrial({})}/></div>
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
          <IconAction icon="download" label="Export Excel Model" disabled={!current} onClick={() => exportModel(false)}>Excel Model</IconAction>
          <IconAction icon="download" label="Export Complete Analysis" disabled={!analysis} onClick={() => exportModel(true)}>Complete Analysis</IconAction>
        </div>
        {picker && <div className="mapping-picker"><p>{picker.title}. {picker.multiple ? 'Use Shift+Click for a range or Ctrl+Click for separate cells.' : 'Select one cell.'}</p>
          <p>{selection.map(addressOf).join(', ') || 'No cells selected'}</p>
          <button onClick={applySelection}>Apply selected mapping</button>{' '}
          {picker.clear && <button onClick={() => { picker.clear(); setPicker(null); }}>Clear mapping</button>}{' '}
          <button onClick={() => setPicker(null)}>Cancel selection</button></div>}
        {tab === 'Economic Model' && <>
          <label>Worksheet<select aria-label="Worksheet" value={sheetName} onChange={(event) => { setSheetName(event.target.value); setEdit(null); }}>
            {validation.sheets.map(({ name }) => <option key={name}>{name}</option>)}</select></label>
          <form className="formula-bar" onSubmit={applyEdit}><label>{selected ? addressOf(selected) : 'Cell'} · Formula / value
            <input disabled={!selected || selection.length !== 1 || Boolean(picker)} value={edit ?? (selectedCell?.formula !== undefined
              ? '=' + selectedCell.formula.replace(/^=/, '') : selectedCell?.value ?? '')} onChange={(event) => setEdit(event.target.value)}/></label>
            <IconAction icon="pencil" label="Apply model edit" type="submit" disabled={edit === null || Boolean(picker)}/>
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

function MappingCell({ title, refValue, select, display, iconOnly, hideRef }) {
  if (iconOnly || !refValue && !display) return <IconAction icon="map" label={title} onClick={select}/>;
  return <button className="mapping-value" type="button" aria-label={title}
    title={title + (refValue ? ' · ' + addressOf(refValue) : '')} onClick={select}>
    <span>{display}</span>{refValue && !hideRef && <small>{refValue.cell}</small>}<Glyph icon="map"/>
  </button>;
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
