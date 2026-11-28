import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './scenario-ui/style.css';
import './scenario-ui/workspace.css';
import './scenario-ui/tooltips.css';
import './style.css';
import EngentHeader from './scenario-ui/EngentHeader.jsx';
import logo from './scenario-ui/engent-logo.png';
import Worksheet from './Worksheet.jsx';
import { readWorkbook } from './workbook.js';
import { compileModel } from './model.js';
import { solveModel } from './solve-browser.js';
import { renderResults } from './results.js';

import Configuration, { MappingPrompt, cellId, newMapping, points } from './OptimizationConfiguration.jsx';
const referenceFields = ['label','ref','left','right'];
const numberOr = (value, fallback) => value.trim() ? Number(value) : fallback;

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
  const [validated, setValidated] = useState(false);
  const [invalid, setInvalid] = useState(null);
  const [selected, setSelected] = useState([]);
  const [navigation, setNavigation] = useState(null);
  const [stale, setStale] = useState(false);
  const revision = useRef(0);

  function invalidate() {
    revision.current++;
    setStatus('');
    setStale(Boolean(result));
    setValidated(false);
    setInvalid(null);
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
      setResult(null); setStale(false); setSelected([]); setNavigation(null);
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
    setSelected([]);
    invalidate();
  }
  function undo() {
    setConfig(history.at(-1));
    setHistory(history.slice(0, -1));
    setSelected([]);
    invalidate();
  }
  function select(target, ref, extend) {
    const id = cellId(target);
    setSelected(current => extend ? current.some(item => item.id === id)
      ? current.filter(item => item.id !== id) : [...current, { id, ref }] : [{ id, ref }]);
    if (ref) setNavigation({ ...ref });
  }
  function begin(target) {
    if (editor) return;
    const value = config[target.key][target.index]?.[target.field];
    const ref = value && typeof value === 'object' ? value : null;
    setEditor({ ...target, sheet: ref?.sheet ?? navigation?.sheet ?? book.sheets[0].name,
      draft: ref?.range ?? String(value ?? '') });
    if (ref) setNavigation({ ...ref });
    setEditError('');
  }
  function confirm(event, input = editor) {
    event?.preventDefault();
    const { key, index, field, draft, sheet } = input;
    try {
      let value = draft.trim();
      if (field === 'right' && value && Number.isFinite(Number(value))) value = Number(value);
      else if (referenceFields.includes(field)) {
        if (!value && (field === 'label' || field === 'right')) value = null;
        else {
          if (field === 'right' && /^[<>]/.test(value)) throw Error('Strict inequalities are unsupported. Choose ≤, ≥ or = in Operator.');
          value = { sheet, range: value.replaceAll('$','').toUpperCase() };
          const cells = points(value);
          if ((key === 'objective' || field === 'label') && cells.length !== 1) throw Error('Select a single cell.');
          if (field === 'label') {
            const label = book.sheets.find(item => item.name === sheet)?.cells[cells[0].cell]?.value;
            if (typeof label !== 'string' || !label.trim()) throw Error('Select a worksheet cell containing a label.');
          }
        }
      } else if (['lower','upper'].includes(field) && value && !Number.isFinite(Number(value))) {
        throw Error('Enter a finite number or clear the bound.');
      }
      const rows = [...config[key]];
      rows[index] = rows[index] ? { ...rows[index], [field]: value } : newMapping(key, book.sheets, value);
      update({ ...config, [key]: rows });
      setEditor(null);
      if (value && typeof value === 'object') select(input, value, false);
    } catch (error) { setEditError(error.message); }
  }
  function changePrompt(patch, commit) {
    const next = { ...editor, ...patch };
    if (patch.sheet) setNavigation({ sheet: patch.sheet });
    if (commit) confirm(null,next);
    else setEditor(next);
    setEditError('');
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
    const requested = ++revision.current;
    setInvalid(null);
    try {
      if (draft.length) throw Error('Confirm or discard worksheet corrections first.');
      const objective = config.objective[0];
      if (!objective) throw Error('Configure the objective first.');
      const model = compileModel(workingSheets(confirmed), {
        objective: objective.ref, direction: objective.direction,
        variables: config.variables.map(row => ({ ...row.ref, type: row.type,
          lower: row.type === 'binary' ? 0 : numberOr(row.lower, -Infinity), upper: row.type === 'binary' ? 1 : numberOr(row.upper, Infinity) })),
        constraints: config.constraints.map(row => ({ name: row.label || row.left.range, left: row.left, relation: row.relation,
          right: row.right })),
      });
      if (!optimize) {
        setValidated(true);
        setStatus('Validated ' + model.variables.length + ' decision cells and ' + model.constraints.length + ' constraints.');
        return;
      }
      setStatus('Optimizing…');
      setPending(true);
      const outcome = await solveModel(model);
      if (revision.current === requested) {
        setResult({ model, outcome });
        setStale(false);
        setStatus('');
      }
    } catch (error) {
      if (revision.current === requested) {
        setStatus(error.message);
        if (!optimize) {
          setValidated(false);
          if (error.configuration) setInvalid({ id: cellId(error.configuration), message: error.message });
        }
      }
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
            <Configuration config={config} sheets={book.sheets} editor={editor} begin={begin} select={select}
              selected={selected.map(item => item.id)} invalid={invalid} remove={(key, index) =>
                update({ ...config, [key]: config[key].filter((_, i) => i !== index) })}
              undo={undo} canUndo={Boolean(history.length)} pending={pending} validated={validated} run={run}>
              {editor && <MappingPrompt editor={editor} sheets={book.sheets} onChange={changePrompt} onConfirm={confirm}
                onCancel={() => setEditor(null)} error={editError}/>}
            </Configuration>
          </div>
          <div className="workspace-output">
            <Worksheet key={book.id} sheets={workingSheets([...confirmed, ...draft])} mapping={referenceFields.includes(editor?.field)}
              navigation={navigation} highlights={selected.map(item => item.ref).filter(Boolean)}
              onPick={value => changePrompt({ sheet: value.sheet, draft: value.range })}
              onSheetChange={sheet => {
                if (editor && referenceFields.includes(editor.field)) setEditor({ ...editor, sheet });
              }}
              corrections={draft.length} onCorrection={(ref, value) => { setDraft([...draft, { ...ref, value }]); invalidate(); }}
              onUndo={() => { setDraft(draft.slice(0, -1)); invalidate(); }}
              onDiscard={() => { setDraft([]); invalidate(); }}
              onConfirm={() => { setConfirmed([...confirmed, ...draft]); setDraft([]); invalidate(); }}/>
            {(confirmed.length > 0 || draft.length > 0) &&
              <p className="note">Worksheet formula cells show imported values. Optimization recalculates the mapped formulas with confirmed numeric edits.</p>}
            {stale && <p role="status">Previous optimization results are stale. Validate and optimize again.</p>}
            <Results result={stale ? null : result}/>
          </div>
        </div>
      </div>}
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
