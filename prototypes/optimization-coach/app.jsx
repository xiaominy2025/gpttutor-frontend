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
import { shape } from './formula.js';
import { solveModel } from './solve-browser.js';
import { renderResults } from './results.js';

import Configuration, { MappingPrompt, cellId, newMapping, parseRefs, points, qualified, refsOf } from './OptimizationConfiguration.jsx';
const referenceFields = ['label','ref','left','right'];
const numberOr = (value, fallback) => value.trim() ? Number(value) : fallback;

function Results({ result, primary }) {
  const container = useRef(null);
  useEffect(() => {
    const node = container.current;
    if (result) renderResults(node, result.model, result.outcome, primary);
    return () => node.replaceChildren();
  }, [result, primary]);
  return <section hidden={!result} className="optimization-results" aria-label="Optimization results" aria-live="polite" ref={container}/>;
}

function App() {
  const [book, setBook] = useState(null);
  const [config, setConfig] = useState({ objective: [], variables: [], constraints: [] });
  const [history, setHistory] = useState([]);
  const [editor, setEditor] = useState(null);
  const [batch, setBatch] = useState(null);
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
      setHistory([]); setEditor(null); setBatch(null); setEditError(''); setConfirmed([]); setDraft([]);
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
    if (editor || batch) return;
    const id = cellId(target);
    setSelected(current => extend ? current.some(item => item.id === id)
      ? current.filter(item => item.id !== id) : [...current, { ...target, id, ref }] : [{ ...target, id, ref }]);
    if (ref) setNavigation({ ...refsOf(ref)[0] });
  }
  function begin(target) {
    if (editor || batch) return;
    const value = config[target.key][target.index]?.[target.field];
    const ref = value && typeof value === 'object' ? value : null;
    const sheet = refsOf(ref)[0]?.sheet ?? navigation?.sheet ?? book.sheets[0].name;
    setEditor({ ...target, adding: !config[target.key][target.index], sheet,
      draft: ref ? refsOf(ref).map(item => item.sheet === sheet ? item.range : qualified(item)).join(', ') : String(value ?? '') });
    if (ref) setNavigation({ ...refsOf(ref)[0] });
    setEditError('');
  }
  function editedValue({ key, index, field, draft, sheet }) {
  let value = draft.trim();
  if (field === 'right' && value && Number.isFinite(Number(value))) value = Number(value);
  else if (referenceFields.includes(field)) {
    if (!value && (field === 'label' || field === 'right')) value = null;
    else {
      if (field === 'right' && /^[<>]/.test(value)) throw Error('Strict inequalities are unsupported. Choose ≤, ≥ or = in Operator.');
      const refs = parseRefs(value, sheet, book.sheets);
      const multiple = key === 'variables' && field === 'ref' ||
        key === 'constraints' && field === 'left' && !config[key][index];
      if (!multiple && refs.length !== 1) throw Error('Select one cell or contiguous range.');
      const cells = refs.flatMap(points);
      const cellKeys = cells.map(item => JSON.stringify([item.sheet,item.cell]));
      if (new Set(cellKeys).size !== cellKeys.length) throw Error('The selection contains overlapping cells.');
      value = multiple ? refs : refs[0];
      if ((key === 'objective' || field === 'label') && cells.length !== 1) throw Error('Select a single cell.');
      if (field === 'label') {
        const label = book.sheets.find(item => item.name === cells[0].sheet)?.cells[cells[0].cell]?.value;
        if (typeof label !== 'string' || !label.trim()) throw Error('Select a worksheet cell containing a label.');
      }
    }
  } else if (['lower','upper'].includes(field) && value && !Number.isFinite(Number(value))) {
    throw Error('Enter a finite number or clear the bound.');
  }
    return value;
  }
  function cancelEdit() {
    setEditor(null);
    setBatch(null);
    setEditError('');
  }
  function confirm(event, input = editor) {
    event?.preventDefault();
    const { key, index, field } = input;
    try {
      const value = editedValue(input);
      const rows = [...config[key]];
      if (key === 'constraints' && field === 'left' && !rows[index]) {
        rows.push(...refsOf(value).map(ref => newMapping(key, book.sheets, ref)));
      } else rows[index] = rows[index] ? { ...rows[index], [field]: value } : newMapping(key, book.sheets, value);
      update({ ...config, [key]: rows });
      cancelEdit();
      if (value && typeof value === 'object') {
        setSelected([{ ...input, id: cellId(input), ref: value }]);
        setNavigation({ ...refsOf(value)[0] });
      }
    } catch (error) { setEditError(error.message); }
  }
  function changePrompt(patch, commit) {
    const next = { ...editor, ...patch };
    if (patch.sheet && patch.sheet !== editor.sheet && !Object.hasOwn(patch, 'draft') && editor.draft.trim()) {
      try {
        const existing = parseRefs(editor.draft, editor.sheet, book.sheets);
        if (existing.length > 1 || editor.key === 'variables' && editor.field === 'ref' ||
            editor.key === 'constraints' && editor.field === 'left' && !config.constraints[editor.index]) {
          next.draft = existing.map(qualified).join(', ');
        }
      } catch { /* Keep partially typed input editable. */ }
    }
    if (patch.sheet && !Object.hasOwn(patch, 'draft')) setNavigation({ sheet: patch.sheet });
    setEditError('');
    if (commit) confirm(null,next);
    else setEditor(next);
  }
  function pick(ref, extend) {
    if (batch) {
      if (batch.replacements.length >= batch.targets.length) {
        setEditError('Too many replacements. Cancel and select exactly ' + batch.targets.length + '.');
        setBatch({ ...batch, blocked: true });
        return;
      }
      setBatch({ ...batch, replacements: [...batch.replacements, ref] });
      setEditError('');
      return;
    }
    if (!editor.adding) {
      confirm(null, { ...editor, sheet: ref.sheet, draft: ref.range });
      return;
    }
    const grouped = editor.key === 'variables' && editor.field === 'ref' ||
      editor.key === 'constraints' && editor.field === 'left' && !config.constraints[editor.index];
    if (!extend || !grouped) {
      changePrompt({ sheet: ref.sheet, draft: ref.range });
      return;
    }
    let current;
    try { current = editor.draft.trim() ? parseRefs(editor.draft, editor.sheet, book.sheets) : []; }
    catch (error) { setEditError(error.message); return; }
    const keys = new Set(points(ref).map(item => JSON.stringify([item.sheet,item.cell])));
    const has = item => keys.has(JSON.stringify([item.sheet,item.cell]));
    const existing = current.flatMap(points);
    const oldKeys = new Set(existing.map(item => JSON.stringify([item.sheet,item.cell])));
    const additions = points(ref).filter(item => !oldKeys.has(JSON.stringify([item.sheet,item.cell])));
    const selected = additions.length ? [...current, ...(additions.length === keys.size ? [ref] :
      additions.map(item => ({ sheet: item.sheet, range: item.cell })))] :
      current.flatMap(item => {
        const cells = points(item);
        const retained = cells.filter(cell => !has(cell));
        return retained.length === cells.length ? [item] : retained.map(cell => ({ sheet: cell.sheet, range: cell.cell }));
      });
    changePrompt({ sheet: ref.sheet, draft: selected.map(item =>
      item.sheet === ref.sheet ? item.range : qualified(item)).join(', ') });
  }
  function startBatch() {
    setBatch({ targets: selected, replacements: [] });
    setEditError('');
  }

  function finishBatch() {
    try {
      if (batch.blocked || batch.replacements.length !== batch.targets.length) {
        throw Error('Select exactly ' + batch.targets.length + ' replacements in mapping order.');
      }
      const next = { ...config };
      const used = new Set();
      for (const [index, target] of batch.targets.entries()) {
        const replacement = batch.replacements[index];
        const original = refsOf(target.ref);
        const cells = points(replacement);
        if (original.length !== 1 || points(original[0]).length !== cells.length ||
            shape(points(original[0])) !== shape(cells)) {
          throw Error('Replacement ' + (index + 1) + ' must match the original cell or range dimensions.');
        }
        for (const cell of cells) {
          const key = JSON.stringify([cell.sheet, cell.cell]);
          if (used.has(key)) throw Error('Replacement ranges must not overlap.');
          used.add(key);
        }
        const value = editedValue({ ...target, sheet: replacement.sheet, draft: replacement.range });
        if (next[target.key] === config[target.key]) next[target.key] = [...config[target.key]];
        const row = next[target.key][target.index];
        next[target.key][target.index] = { ...row, [target.field]: value };
      }
      const modelSheets = workingSheets(confirmed);
      const locations = batch.targets.flatMap((target, index) => target.field === 'label' ? [] : points(batch.replacements[index])
        .map(ref => ({ ...ref, decision: target.key === 'variables' })));
      for (const ref of locations) {
        const cell = modelSheets.find(sheet => sheet.name === ref.sheet)?.cells[ref.cell];
        if (cell?.error || !(Number.isFinite(cell?.value) || (!ref.decision && cell?.formula))) {
          throw Error(ref.sheet + '!' + ref.cell + ' is not a compatible ' + (ref.decision ? 'numeric input.' : 'model value.'));
        }
        if (ref.decision && cell.formula !== undefined) throw Error(ref.sheet + '!' + ref.cell + ' is a formula, not a decision input.');
      }
      for (const { key, index } of batch.targets) {
        if (key !== 'constraints') continue;
        const { left, right } = next.constraints[index];
        if (!right || typeof right !== 'object') continue;
        const lhs = points(left), rhs = points(right);
        if (rhs.length !== 1 && (lhs.length !== rhs.length || shape(lhs) !== shape(rhs))) {
          throw Error('Constraint ' + (index + 1) + ' requires matching left and right range dimensions.');
        }
      }
      if (next.objective.length && next.variables.length && next.constraints.every(row => row.right != null)) {
        compileConfiguration(next);
      }
      update(next);
      cancelEdit();
    } catch (error) { setEditError(error.message); }
  }
  const primary = config.objective[0]?.ref.sheet ?? book?.sheets[0].name;
  let promptRefs = [];
  if (editor && referenceFields.includes(editor.field) && editor.draft && book) {
    try { promptRefs = parseRefs(editor.draft, editor.sheet, book.sheets); } catch { /* Incomplete input stays editable. */ }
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
  function compileConfiguration(config) {
    const objective = config.objective[0];
    if (!objective) throw Error('Configure the objective first.');
    return compileModel(workingSheets(confirmed), {
      objective: objective.ref, direction: objective.direction,
      variables: config.variables.map(row => ({ refs: refsOf(row.ref), type: row.type,
        lower: row.type === 'binary' ? 0 : numberOr(row.lower, -Infinity), upper: row.type === 'binary' ? 1 : numberOr(row.upper, Infinity) })),
      constraints: config.constraints.map(row => ({ name: (row.label && book.sheets.find(sheet => sheet.name === row.label.sheet)?.cells[row.label.range]?.value) || '', left: row.left, relation: row.relation,
        right: row.right })),
    });
  }
  async function run(optimize) {
    const requested = ++revision.current;
    setInvalid(null);
    try {
      if (draft.length) throw Error('Confirm or discard worksheet corrections first.');
      const model = compileConfiguration(config);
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
    <main className="engent-workspace optimization-workspace" onKeyDownCapture={event => {
      if (event.key === 'Escape' && (editor || batch) && !event.target.closest('.mapping-entry')) { event.preventDefault(); event.stopPropagation(); cancelEdit(); }
      if (event.key === 'Enter' && batch && event.target.closest('.sheet-scroll')) {
        event.preventDefault(); event.stopPropagation(); finishBatch();
      }
    }}>
      <div className="toolbar">
        <label>Import Excel workbook<input type="file" accept=".xlsx" onChange={load}/></label>
        {book && <span>{book.name}</span>}
      </div>
      {status && <p role="status">{status}</p>}
      {book && <div className="workbench mapped-workspace">
        <div className="workspace-group" data-group="model">
          <div className="workspace-controls">
            <Configuration config={config} sheets={book.sheets} editor={editor} batch={batch} begin={begin} select={select} editError={editError}
              onChange={changePrompt} onConfirm={confirm} onCancel={cancelEdit} startBatch={startBatch} finishBatch={finishBatch}
              canBatch={selected.length > 1 && selected.every(item => refsOf(item.ref).length === 1)}
              selected={selected.map(item => item.id)} primary={primary} invalid={invalid} remove={(key, index) =>
                update({ ...config, [key]: config[key].filter((_, i) => i !== index) })}
              undo={undo} canUndo={Boolean(history.length)} pending={pending} validated={validated} run={run}>
              {editor?.adding && <MappingPrompt editor={editor} sheets={book.sheets} onChange={changePrompt} onConfirm={confirm}
                onCancel={cancelEdit} error={editError}/>}
            </Configuration>
          </div>
          <div className="workspace-output">
            <Worksheet key={book.id} sheets={workingSheets([...confirmed, ...draft])} mapping={Boolean(batch) || referenceFields.includes(editor?.field)}
              navigation={navigation} highlights={batch ? batch.replacements : editor && referenceFields.includes(editor.field) ? promptRefs : selected.flatMap(item => refsOf(item.ref))}
              onPick={pick}
              onSheetChange={sheet => {
                if (editor?.adding && referenceFields.includes(editor.field)) changePrompt({ sheet });
                else setNavigation({ sheet });
              }}
              corrections={draft.length} onCorrection={(ref, value) => { setDraft([...draft, { ...ref, value }]); invalidate(); }}
              onUndo={() => { setDraft(draft.slice(0, -1)); invalidate(); }}
              onDiscard={() => { setDraft([]); invalidate(); }}
              onConfirm={() => { setConfirmed([...confirmed, ...draft]); setDraft([]); invalidate(); }}/>
            {(confirmed.length > 0 || draft.length > 0) &&
              <p className="note">Worksheet formula cells show imported values. Optimization recalculates the mapped formulas with confirmed numeric edits.</p>}
          </div>
        </div>
        <div className="optimization-results-row">{stale && <p role="status">Previous optimization results are stale. Validate and optimize again.</p>}<Results result={stale ? null : result} primary={primary}/></div>
      </div>}
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
