import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './scenario-ui/style.css';
import './scenario-ui/workspace.css';
import './scenario-ui/tooltips.css';
import './style.css';
import EngentHeader from './scenario-ui/EngentHeader.jsx';
import logo from './scenario-ui/engent-logo.png';
import IconAction from './scenario-ui/IconAction.jsx';
import { PanelHeading } from './scenario-ui/PanelHeading.jsx';
import Worksheet from './Worksheet.jsx';
import { readWorkbook } from './workbook.js';
import { compileModel } from './model.js';
import { solveModel } from './solve-browser.js';
import { renderResults } from './results.js';

const groups = [
  { key: 'objective', title: 'Objective', columns: ['Label', 'Cell', 'Direction'] },
  { key: 'variables', title: 'Decision Variables', columns: ['Label', 'Cell / range', 'Type', 'Bounds'] },
  { key: 'constraints', title: 'Constraints', columns: ['Label', 'Left', 'Relationship', 'Right'] },
];
const relationships = { '<=': '≤', '>=': '≥', '=': '=' };
const showRef = ref => ref?.range ? ref.sheet + '!' + ref.range : '—';
const numberOr = (value, fallback) => value.trim() ? Number(value) : fallback;
const emptyRef = sheet => ({ sheet, range: '' });

function defaultRow(key, sheet) {
  const ref = emptyRef(sheet);
  if (key === 'objective') return { label: '', ref, direction: 'maximize' };
  if (key === 'variables') return { label: '', ref, type: 'continuous', lower: '', upper: '' };
  return { label: '', left: ref, relation: '<=', mode: 'constant', constant: '', right: ref };
}

function rowCells(key, row) {
  const title = row.label || '—';
  if (key === 'objective') return [title, showRef(row.ref), row.direction === 'maximize' ? 'Maximize' : 'Minimize'];
  if (key === 'variables') return [title, showRef(row.ref), row.type,
    (row.lower || '0') + ' to ' + (row.upper || (row.type === 'binary' ? '1' : '∞'))];
  return [title, showRef(row.left), relationships[row.relation], row.mode === 'constant' ? row.constant : showRef(row.right)];
}

function ReferenceField({ title, sheets, value, onChange, active, onPick }) {
  return <fieldset className="reference-field">
    <legend>{title}</legend>
    <label>Worksheet<select aria-label={title + ' worksheet'} value={value.sheet}
      onChange={event => onChange({ ...value, sheet: event.target.value })}>
      {sheets.map(({ name }) => <option key={name}>{name}</option>)}
    </select></label>
    <label>Cell or range<input aria-label={title + ' reference'} placeholder="A1 or B2:D2" value={value.range}
      onChange={event => onChange({ ...value, range: event.target.value })}/></label>
    <IconAction icon="map" label={'Select ' + title.toLowerCase() + ' in worksheet'} aria-pressed={active} onClick={onPick}/>
  </fieldset>;
}

function RowEditor({ editor, sheets, update, pick, apply, cancel, error }) {
  const { key, row, field } = editor;
  const ref = (name, title) => <ReferenceField title={title} sheets={sheets} value={row[name]}
    onChange={value => update({ [name]: value })} active={field === name} onPick={() => pick(field === name ? null : name)}/>;
  return <form className="optimization-editor" onSubmit={apply}>
    <label>Label<input value={row.label} onChange={event => update({ label: event.target.value })}/></label>
    {key === 'objective' && <>{ref('ref', 'Objective')}
      <label>Direction<select aria-label="Direction" value={row.direction} onChange={event => update({ direction: event.target.value })}>
        <option value="maximize">Maximize</option><option value="minimize">Minimize</option>
      </select></label></>}
    {key === 'variables' && <>{ref('ref', 'Decision')}
      <label>Variable type<select aria-label="Variable type" value={row.type} onChange={event => update({ type: event.target.value })}>
        <option value="continuous">Continuous</option><option value="integer">Integer</option><option value="binary">Binary</option>
      </select></label>
      <div className="optimization-bounds">
        <label>Lower bound<input value={row.lower} placeholder="0" onChange={event => update({ lower: event.target.value })}/></label>
        <label>Upper bound<input value={row.upper} placeholder={row.type === 'binary' ? '1' : 'Unbounded'}
          onChange={event => update({ upper: event.target.value })}/></label>
      </div></>}
    {key === 'constraints' && <>{ref('left', 'Left')}
      <label>Relationship<select aria-label="Relationship" value={row.relation} onChange={event => update({ relation: event.target.value })}>
        {Object.entries(relationships).map(([value, symbol]) => <option key={value} value={value}>{symbol}</option>)}
      </select></label>
      <label>Right side<select aria-label="Right side" value={row.mode} onChange={event => update({ mode: event.target.value })}>
        <option value="constant">Fixed value</option><option value="reference">Worksheet cell or range</option>
      </select></label>
      {row.mode === 'constant' ? <label>Right value<input value={row.constant} onChange={event => update({ constant: event.target.value })}/></label>
        : ref('right', 'Right')}</>}
    {field && <p className="note">Select a worksheet cell, Shift-click to extend, or drag across a range.</p>}
    {error && <p className="configuration-error" role="alert">{error}</p>}
    <div className="configuration-confirm">
      <button type="button" onClick={cancel}>Cancel</button><button type="submit" className="primary">Apply</button>
    </div>
  </form>;
}

function Configuration({ config, editor, edit, remove, undo, canUndo, pending, run, children }) {
  const [shown, setShown] = useState(true);
  return <section className="configuration-panel" data-workspace-panel="configuration">
    <PanelHeading title="Analysis Configuration" id="configuration-content" open={shown} toggle={() => setShown(value => !value)}>
      {shown && <IconAction icon="reset" label="Undo mapping change" disabled={!canUndo || Boolean(editor)} onClick={undo}/>}
    </PanelHeading>
    <div id="configuration-content" hidden={!shown}>
      {groups.map(({ key, title, columns }) => <details key={key} open>
        <summary>{title}</summary>
        <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label={title}>
          <thead><tr>{columns.map(column => <th scope="col" key={column}>{column}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{config[key].map((row, index) => <tr key={index}>
            {rowCells(key, row).map((cell, i) => <td key={i}>{cell}</td>)}
            <td><div className="optimization-row-actions">
              <IconAction icon="pencil" label={'Edit ' + title + ' ' + (index + 1)} disabled={Boolean(editor)} onClick={() => edit(key, index)}/>
              {key !== 'objective' && <IconAction icon="trash" label={'Remove ' + title + ' ' + (index + 1)} disabled={Boolean(editor)} onClick={() => remove(key, index)}/>}
            </div></td>
          </tr>)}</tbody>
        </table></div>
        {editor?.key === key ? children : (key !== 'objective' || !config.objective.length) &&
          <IconAction icon="plus" label={{ objective: 'Configure objective', variables: 'Add decision variables', constraints: 'Add constraint' }[key]}
            disabled={Boolean(editor)} onClick={() => edit(key, config[key].length)}/>}
      </details>)}
      <div className="configuration-confirm">
        <button type="button" disabled={pending || Boolean(editor)} onClick={() => run(false)}>Validate</button>
        <button type="button" className="primary" disabled={pending || Boolean(editor)} onClick={() => run(true)}>Optimize</button>
      </div>
    </div>
  </section>;
}

function Results({ result }) {
  const container = useRef(null);
  useEffect(() => {
    const node = container.current;
    if (result) renderResults(node, result.model, result.outcome);
    return () => node.replaceChildren();
  }, [result]);
  return <section hidden={!result} className="optimization-results" aria-label="Optimization results" aria-live="polite" ref={container}/>;
}

function App() {
  const [book, setBook] = useState(null);
  const [config, setConfig] = useState({ objective: [], variables: [], constraints: [] });
  const [history, setHistory] = useState([]);
  const [editor, setEditor] = useState(null);
  const [editError, setEditError] = useState('');
  const [confirmed, setConfirmed] = useState([]);
  const [draft, setDraft] = useState([]);
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);
  const revision = useRef(0);

  function invalidate() {
    revision.current++;
    setStatus('');
    setResult(null);
    setPending(false);
  }
  async function load(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    invalidate();
    const requested = revision.current;
    try {
      if (file.size > 15_000_000) throw Error('Workbook exceeds the supported file size.');
      const sheets = readWorkbook(new Uint8Array(await file.arrayBuffer()));
      if (!sheets.length) throw Error('No worksheets found.');
      if (requested !== revision.current) return;
      setBook({ name: file.name, sheets, id: requested });
      setConfig({ objective: [], variables: [], constraints: [] });
      setHistory([]); setEditor(null); setEditError(''); setConfirmed([]); setDraft([]);
    } catch (error) {
      if (requested === revision.current) setStatus(error.message);
    }
  }
  function update(next) {
    setHistory(old => [...old, config]);
    setConfig(next);
    invalidate();
  }
  function undo() {
    setConfig(history.at(-1));
    setHistory(history.slice(0, -1));
    invalidate();
  }
  function edit(key, index) {
    setEditor({ key, index, row: config[key][index] ?? defaultRow(key, book.sheets[0].name), field: null });
    setEditError('');
  }
  function patchEditor(patch) {
    setEditor(current => ({ ...current, row: { ...current.row, ...patch } }));
    setEditError('');
  }
  function apply(event) {
    event.preventDefault();
    const { key, row, index } = editor;
    const refs = key !== 'constraints' ? [row.ref] : row.mode === 'reference' ? [row.left, row.right] : [row.left];
    const pattern = /^\$?[a-z]{1,3}\$?[1-9]\d{0,6}(?::\$?[a-z]{1,3}\$?[1-9]\d{0,6})?$/i;
    if (refs.some(ref => !pattern.test(ref.range.trim())) || (key === 'objective' && row.ref.range.includes(':'))) {
      setEditError('Enter a valid worksheet ' + (key === 'objective' ? 'cell.' : 'cell or range.'));
      return;
    }
    if (key === 'constraints' && row.mode === 'constant' && (!row.constant.trim() || !Number.isFinite(Number(row.constant)))) {
      setEditError('Enter a finite right-side value.');
      return;
    }
    if (key === 'variables' && [row.lower, row.upper].some(value => value.trim() && !Number.isFinite(Number(value)))) {
      setEditError('Enter finite bounds or leave them blank for defaults.');
      return;
    }
    const rows = [...config[key]];
    rows[index] = row;
    update({ ...config, [key]: rows });
    setEditor(null);
  }
  function workingSheets(edits) {
    return book.sheets.map(sheet => {
      const changes = edits.filter(item => item.sheet === sheet.name);
      if (!changes.length) return sheet;
      const cells = { ...sheet.cells };
      for (const { cell, value } of changes) cells[cell] = { ...cells[cell], value };
      return { ...sheet, cells };
    });
  }
  async function run(optimize) {
    invalidate();
    const requested = revision.current;
    try {
      if (draft.length) throw Error('Confirm or discard worksheet corrections first.');
      const objective = config.objective[0];
      if (!objective) throw Error('Configure the objective first.');
      const model = compileModel(workingSheets(confirmed), {
        objective: objective.ref, direction: objective.direction,
        variables: config.variables.map(row => ({ ...row.ref, type: row.type,
          lower: numberOr(row.lower, 0), upper: numberOr(row.upper, Infinity) })),
        constraints: config.constraints.map(row => ({ name: row.label || row.left.range, left: row.left, relation: row.relation,
          right: row.mode === 'constant' ? Number(row.constant) : row.right })),
      });
      if (!optimize) {
        setStatus('Validated ' + model.variables.length + ' decision cells and ' + model.constraints.length + ' constraints.');
        return;
      }
      setStatus('Optimizing…');
      setPending(true);
      const outcome = await solveModel(model);
      if (revision.current === requested) {
        setResult({ model, outcome });
        setStatus('');
      }
    } catch (error) {
      if (revision.current === requested) setStatus(error.message);
    } finally {
      if (revision.current === requested) setPending(false);
    }
  }

  return <>
    <EngentHeader logoUrl={logo} pageName="Optimization Coach" status="Guest"
      navigation={<a href="https://www.engentlabs.com/explore">Explore Tools</a>}/>
    <main className="engent-workspace optimization-workspace">
      <div className="toolbar">
        <label>Import Excel workbook<input type="file" accept=".xlsx" onChange={load}/></label>
        {book && <span>{book.name}</span>}
      </div>
      {status && <p role="status">{status}</p>}
      {book && <div className="workbench mapped-workspace">
        <div className="workspace-group" data-group="model">
          <div className="workspace-controls">
            <Configuration config={config} editor={editor} edit={edit} remove={(key, index) =>
              update({ ...config, [key]: config[key].filter((_, i) => i !== index) })}
            undo={undo} canUndo={Boolean(history.length)} pending={pending} run={run}>
              {editor && <RowEditor editor={editor} sheets={book.sheets} update={patchEditor}
                pick={field => setEditor({ ...editor, field })} apply={apply} cancel={() => setEditor(null)} error={editError}/>}
            </Configuration>
          </div>
          <div className="workspace-output">
            <Worksheet key={book.id} sheets={workingSheets([...confirmed, ...draft])} mapping={Boolean(editor?.field)}
              onPick={value => patchEditor({ [editor.field]: value })}
              corrections={draft.length} onCorrection={(ref, value) => { setDraft([...draft, { ...ref, value }]); invalidate(); }}
              onUndo={() => { setDraft(draft.slice(0, -1)); invalidate(); }}
              onDiscard={() => { setDraft([]); invalidate(); }}
              onConfirm={() => { setConfirmed([...confirmed, ...draft]); setDraft([]); invalidate(); }}/>
            {(confirmed.length > 0 || draft.length > 0) &&
              <p className="note">Worksheet formula cells show imported values. Optimization recalculates the mapped formulas with confirmed numeric edits.</p>}
            <Results result={result}/>
          </div>
        </div>
      </div>}
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
