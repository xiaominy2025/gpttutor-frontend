import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './scenario-ui/style.css';
import './scenario-ui/workspace.css';
import './scenario-ui/tooltips.css';
import './style.css';
import EngentHeader from './scenario-ui/EngentHeader.jsx';
import logo from './scenario-ui/engent-logo.png';
import Worksheet from './Worksheet.jsx';
import { readWorkbook } from './workbook.js';
import { compileModel, recalculate } from './model.js';
import { shape } from './formula.js';
import { solveModel } from './solve-browser.js';
import AnalysisPanels from './AnalysisPanels.jsx';
import { workbookInterpretation } from './workbook-interpretation.js';
import { advisorEvidence, advisorFallback } from './management.js';
import { analyze, explore } from './analysis.js';
import IconAction from './scenario-ui/IconAction.jsx';
import { downloadProject, writeLocalProject } from './local-project-save.js';
import { openProject, serializeProject } from './project.js';
import { downloadExcel, printReport } from './exports.jsx';
import { useModelLayout } from './model-layout.js';
import { useWorkspaceTooltips } from './scenario-ui/workspace-tooltips.js';
const stages = {
  model: ['Economic Model',['model']],
  results: ['Optimization Results',['results']],
  debottleneck: ['Debottlenecking Analysis',['debottleneck']],
  advisor: ['Decision Advisor',['advisor']],
};

import Configuration, { MappingPrompt, cellId, newMapping, parseRefs, points, qualified, refsOf } from './OptimizationConfiguration.jsx';
const referenceFields = ['label','ref','left','right','lower','upper'];
const boundOr = (value, fallback) => typeof value === 'object' && value ? value : value === '' || value == null ? fallback : Number(value);

function App() {
  useWorkspaceTooltips();
  const [book, setBook] = useState(null);
  const [stage, setStage] = useState('model');
  const [panels, setPanels] = useState({ model: true });
  const modelLayout=useModelLayout(book?.id);
  const [assessment, setAssessment] = useState(null);
  const [analysisStatus, setAnalysisStatus] = useState('');
  const [optimizedView, setOptimizedView] = useState(false);
  const [actions, setActions] = useState('');
  const [actionsReview, setActionsReview] = useState(false);
  const [advisor, setAdvisor] = useState({});
  const [managementObjective, setManagementObjective] = useState('');
  const adviceRevision = useRef(0);
  const upload = useRef(null);
  const localFile = useRef(null);
  const projectHandle = useRef(null);
  const dirty = useRef(false);
  const [projectName,setProjectName] = useState('');
  const [worksheetEdit,setWorksheetEdit] = useState(null);
  const [replacement,setReplacement] = useState(null);
  const replacementDialog = useRef(null);
  useEffect(() => {
    if (replacement) replacementDialog.current?.showModal();
  }, [replacement]);
  const [saving,setSaving] = useState(false);
  const readRequest = useRef(0);
  const projectState = useRef(null);
  const saveBusy = useRef(false);
  useEffect(() => {
    function protect(event) {
      if (!dirty.current && !projectState.current?.pending && !saveBusy.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload',protect);
    return () => window.removeEventListener('beforeunload',protect);
  }, []);
  function resetProject() {
    readRequest.current++;
    invalidate(); setBook(null); setResult(null); setStale(false); setActions(''); setManagementObjective(''); setActionsReview(false); setHistory([]); setSelected([]);
    setNavigation(null); setConfirmed([]); setDraft([]); cancelEdit(); setWorksheetEdit(null); go('model');
    setConfig({ objective: [], variables: [], constraints: [] });
    projectHandle.current = null; setProjectName(''); dirty.current = false;
  }
  function showPendingEdits() {
    go('model');
    setStatus('Finish or cancel the active edit, and confirm or discard pending worksheet corrections before continuing.');
  }
  function replaceProject(apply) {
    if (saveBusy.current) return;
    if (projectState.current.pending) { showPendingEdits(); return; }
    if (dirty.current) setReplacement(() => apply);
    else apply();
  }
  async function loadProjectFile(file, handle = null) {
    if (!file || saveBusy.current) return;
    const request = ++readRequest.current;
    try {
      if (file.size > 22_000_000) throw Error('Project exceeds the supported size.');
      const restored = openProject(await file.text());
      if (request !== readRequest.current) return;
      replaceProject(() => {
        resetProject();
        setBook({ ...restored.book, id: revision.current });
        setConfig(restored.config); setConfirmed(restored.confirmed); setActions(restored.actions); setManagementObjective(restored.managementObjective); setActionsReview(Boolean(restored.actions));
        if (restored.previousAdvice) setAdvisor({ previous: restored.previousAdvice });
        projectHandle.current = handle;
        setProjectName(file.name);
        setStatus('Project opened. Workbook and confirmed corrections restored. Run Optimization to regenerate results.' +
          (restored.config.constraints.some(row => row.right == null) ? ' Complete any missing constraint limits before running.' : ''));
      });
    } catch (error) { if (request === readRequest.current) setStatus(error.message); }
  }
  async function chooseProject() {
    if (saveBusy.current) return;
    if (projectState.current.pending) { showPendingEdits(); return; }
    if (!window.showOpenFilePicker) { localFile.current.click(); return; }
    const request = ++readRequest.current;
    try {
      const [handle] = await window.showOpenFilePicker({ multiple:false, types:[{ description:'Optimization project', accept:{ 'application/json':['.json'] } }] });
      const file = await handle.getFile();
      if (request === readRequest.current) await loadProjectFile(file,handle);
    } catch (error) { if (error.name !== 'AbortError') setStatus(error.message); }
  }
  async function saveProject(saveAs) {
    if (!book || saveBusy.current) return false;
    if (projectState.current.pending) { showPendingEdits(); return false; }
    saveBusy.current = true;
    setSaving(true);
    const snapshot = projectState.current;
    try {
      const text = serializeProject(book,config,confirmed,actions,advisor,managementObjective);
      const answer = await writeLocalProject({text,name:projectName || book.name.replace(/\.xlsx$/i,'')+'.optimization.json',
        handle:projectHandle.current,saveAs,picker:window.showSaveFilePicker?.bind(window),download:downloadProject});
      if (!answer) { setStatus('Save canceled.'); return false; }
      if (answer.downloaded) {
        setStatus('Project download started. Check that the file was saved before replacing this project.');
        return false;
      }
      projectHandle.current = answer.handle;
      setProjectName(answer.name);
      const current = projectState.current;
      const saved = !current.pending && snapshot.values.every((value,index) => value===current.values[index]);
      if (saved) dirty.current = false;
      setStatus(saved ? 'Project saved.' : 'Project saved. Newer changes still need saving.');
      return saved;
    } catch (error) {
      setStatus(error.name==='AbortError' ? 'Save canceled.' : error.message);
      return false;
    } finally {
      saveBusy.current = false;
      setSaving(false);
    }
  }
  async function exportCurrent(kind) {
    if (!result?.outcome.optimized || stale || projectState.current.pending || analysisStatus) return;
    try {
      const snapshot = { book, result, assessment, primary, confirmed, workingSheets, advisor, actions, managementObjective };
      if (kind === 'excel') downloadExcel(snapshot);
      else await printReport(snapshot);
    } catch (error) { setStatus(error.message); }
  }
  function go(next, keepModel = false) {
    setStage(next);
    setPanels(Object.fromEntries([...stages[next][1], ...(keepModel ? ['model'] : [])].map(key => [key,true])));
  }
  function togglePair(key) {
    if (key==='model' && panels.model) {
      if (projectState.current.pending) { showPendingEdits(); return; }
      cancelEdit(); setSelected([]);
    }
    setPanels(current => ({...current,[key]:!current[key]}));
  }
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
  const [invalid, setInvalid] = useState(null);
  const [selected, setSelected] = useState([]);
  const [navigation, setNavigation] = useState(null);
  const [stale, setStale] = useState(false);
  const revision = useRef(0);
  const worksheetPending = Boolean(worksheetEdit || draft.length);
  projectState.current = {
    pending: Boolean(worksheetPending || editor || batch),
    values: [book,config,confirmed,actions,advisor,managementObjective],
  };

  function invalidate() {
    revision.current++;
    setStatus('');
    setStale(Boolean(result));
    if (actions) setActionsReview(true);
    setAssessment(null); setAnalysisStatus(''); setOptimizedView(false); setAdvisor({});
    setInvalid(null);
    setPending(false);
  }
  async function load(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const request = ++readRequest.current;
    try {
      if (file.size > 15_000_000) throw Error('Workbook exceeds the supported file size.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const sheets = readWorkbook(bytes);
      if (!sheets.length) throw Error('No worksheets found.');
      if (request !== readRequest.current) return;
      replaceProject(() => {
        resetProject();
        setBook({ name:file.name, sheets, bytes, id:revision.current });
        dirty.current = true;
      });
    } catch (error) {
      if (request === readRequest.current) setStatus(error.message);
    }
  }
  function update(next) {
    dirty.current = true;
    setHistory(old => [...old, config]);
    setConfig(next);
    setSelected([]);
    invalidate();
  }
  function undo() {
    dirty.current = true;
    setConfig(history.at(-1));
    setHistory(history.slice(0, -1));
    setSelected([]);
    invalidate();
  }
  function selectMany(targets, extend) {
    if (editor?.adding || batch) return;
    if (editor) { setEditor(null); setEditError(''); }
    const entries = targets.map(item => ({ ...item, id: cellId(item) }));
    setSelected(current => extend ? [...new Map([...current,...entries].map(item => [item.id,item])).values()] : entries);
    const first = entries.find(item => refsOf(item.ref).length);
    if (first) setNavigation({ ...refsOf(first.ref)[0] });
  }
  function select(target, ref, extend) {
    if (batch || editor?.adding || editor && !extend) return;
    if (editor && extend) setEditor(null);
    const id = cellId(target);
    setSelected(current => extend ? current.some(item => item.id === id)
      ? current.filter(item => item.id !== id) : [...current, { ...target, id, ref }] : [{ ...target, id, ref }]);
    if (ref) setNavigation({ ...refsOf(ref)[0] });
  }
  function begin(target) {
    if (editor?.adding || batch) return;
    const value = config[target.key][target.index]?.[target.field];
    const ref = value && typeof value === 'object' ? value : null;
    if (config[target.key][target.index]) setSelected([{ ...target, id: cellId(target), ref }]);
    const sheet = refsOf(ref)[0]?.sheet ?? navigation?.sheet ?? book.sheets[0].name;
    setEditor({ ...target, adding: !config[target.key][target.index], sheet,
      draft: ref ? refsOf(ref).map(item => item.sheet === sheet ? item.range : qualified(item)).join(', ') : String(value ?? '') });
    if (ref) setNavigation({ ...refsOf(ref)[0] });
    setEditError('');
  }
  function editedValue({ key, index, field, draft, sheet }) {
  let value = draft.trim();
  if (['right','lower','upper'].includes(field) && value && Number.isFinite(Number(value))) value = Number(value);
  else if (referenceFields.includes(field)) {
    if (!value && ['label','right','lower','upper'].includes(field)) value = null;
    else {
      if (field === 'right' && /^[<>]/.test(value)) throw Error('Strict inequalities are unsupported. Choose ≤, ≥ or = in Operator.');
      const refs = parseRefs(value, sheet, book.sheets);
      const multiple = key === 'variables' && ['ref','lower','upper'].includes(field) ||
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
      const next={ ...config,[key]:rows };
      if (!input.adding && referenceFields.includes(field)) {
        const row=rows[index];
        if (key==='constraints' && row.right && typeof row.right==='object') {
          const left=points(row.left),right=points(row.right);
          if (right.length!==1 && (left.length!==right.length || shape(left)!==shape(right))) {
            throw Error('Use one limit cell or a range matching the left side.');
          }
        }
        let existingValid=false;
        try { compileConfiguration(config); existingValid=true; } catch { /* Other unfinished mappings are allowed while editing. */ }
        if (existingValid) compileConfiguration(next);
      }
      update(next);
      cancelEdit();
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
      try {
        const sheets = workingSheets(confirmed);
        for (const cell of points(ref)) {
          const item = sheets.find(sheet => sheet.name === cell.sheet)?.cells[cell.cell];
          if (editor.field === 'label') continue;
          const decision = editor.key === 'variables' && editor.field === 'ref';
          if ((!Number.isFinite(item?.value) && !item?.formula) || decision && item?.formula !== undefined) {
            throw Error(cell.sheet + '!' + cell.cell + ' is not a compatible model cell.');
          }
        }
      } catch (error) { setEditError(error.message); return; }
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
  function clearBound(target) {
    if (batch || editor?.adding) return;
    const rows = config[target.key].map((row,index) => index === target.index ? { ...row, [target.field]: '' } : row);
    update({ ...config,[target.key]:rows }); cancelEdit();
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
  const roles = useMemo(() => {
    const result = new Map();
    function assign(refs,role) {
      for (const ref of refsOf(refs)) {
        if (!ref || typeof ref !== 'object') continue;
        try {
          for (const cell of points(ref)) {
            const key=JSON.stringify([cell.sheet,cell.cell]);
            const prior=result.get(key) ?? [];
            if (!prior.includes(role)) result.set(key,[...prior,role]);
          }
        } catch { /* Invalid draft references are reported during validation. */ }
      }
    }
    assign(config.objective[0]?.ref,'objective');
    for (const row of config.variables) assign(row.ref,'decision');
    for (const row of config.constraints) { assign(row.left,'constraint'); assign(row.right,'constraint'); }
    for (const row of config.variables) if (row.type !== 'binary') { assign(row.lower,'constraint'); assign(row.upper,'constraint'); }
    return result;
  },[config]);
  let promptRefs = [];
  if (editor && referenceFields.includes(editor.field) && editor.draft && book) {
    try { promptRefs = parseRefs(editor.draft, editor.sheet, book.sheets); } catch { /* Incomplete input stays editable. */ }
  }

  function workingSheets(edits) {
    return book.sheets.map(sheet => {
      const changes = edits.filter(item => item.sheet === sheet.name);
      if (!changes.length) return sheet;
      const cells = { ...sheet.cells };
      for (const { cell, value, formula } of changes) cells[cell] = { ...cells[cell], value, formula, formulaType: formula === undefined ? undefined : 'normal', error: false };
      return { ...sheet, cells };
    });
  }
  function compileConfiguration(config) {
    const legacy = config.variables.flatMap((row,index) => ['lower','upper'].filter(field =>
      row.type !== 'binary' && (typeof row[field] === 'number' || typeof row[field] === 'string' && row[field].trim()))
      .map(field => ({ key:'variables', index, field })))
      .concat(config.constraints.flatMap((row,index) => typeof row.right === 'number' ? [{key:'constraints',index,field:'right'}] : []));
    if (legacy.length) {
      const error = Error('This project has legacy numeric limits. Map the same values from the worksheet before running optimization.');
      error.configuration = legacy[0]; throw error;
    }
    const objective = config.objective[0];
    if (!objective) throw Error('Configure the objective first.');
    return compileModel(workingSheets(confirmed), {
      objective: objective.ref, direction: objective.direction,
      variables: config.variables.map(row => ({ refs: refsOf(row.ref), type: row.type,
        lower: row.type === 'binary' ? 0 : boundOr(row.lower, -Infinity), upper: row.type === 'binary' ? 1 : boundOr(row.upper, Infinity) })),
      constraints: config.constraints.map(row => ({ name: (row.label && book.sheets.find(sheet => sheet.name === row.label.sheet)?.cells[row.label.range]?.value) || '', left: row.left, relation: row.relation,
        right: row.right })),
    });
  }
  async function run() {
    const requested = ++revision.current;
    setInvalid(null);
    try {
      if (projectState.current.pending) throw Error('Finish or cancel edits and resolve pending worksheet corrections before running optimization.');
      const model = compileConfiguration(config);
      setAssessment(null); setAnalysisStatus('');
      setAdvisor(current => ({ previous: current.sections ?? current.previous }));
      setStatus('Optimizing…');
      setPending(true);
      const outcome = await solveModel(model);
      if (revision.current !== requested) return;
      const metrics = analyze(model, outcome);
      const text = ref => ref && book.sheets.find(sheet => sheet.name === ref.sheet)?.cells[ref.range]?.value;
      const variableLabels = config.variables.flatMap(row => {
        const group=refsOf(row.ref).flatMap(points);
        return group.map(ref => {
          const input=book.sheets.find(sheet=>sheet.name===ref.sheet)?.cells;
          const [,column,number]=ref.cell.match(/^([A-Z]+)(\d+)$/);
          const heading=group.length>1 && [1,2,3].map(step=>input?.[column+(Number(number)-step)]?.value)
            .find(value=>typeof value==='string' && value.trim() && value.length<=100);
          return heading || text(row.label);
        });
      });
      const objectiveRef={sheet:config.objective[0].ref.sheet,cell:config.objective[0].ref.range};
      const objectiveLabel=text(config.objective[0].label);
      const interpretation=workbookInterpretation(workingSheets(confirmed),model,objectiveRef,objectiveLabel);
      setResult({ model, outcome, metrics, objectiveLabel, objectiveRef, interpretation, variableLabels });
      setStale(false); setStatus(''); go('results', true);
      setOptimizedView(Boolean(outcome.optimized));
      setPending(false);
      if (outcome.optimized) {
        setAnalysisStatus('Checking individual constraint relaxations…');
        try {
          const next = await explore(model, outcome, metrics.rows, solveModel, () => revision.current === requested,
            (done,total) => setAnalysisStatus('Checking individual relaxations: ' + done + ' of ' + total + '…'));
          if (revision.current === requested) setAssessment(next);
        } catch {
          if (revision.current === requested) setAssessment({ classification:'unclear', assessmentStatus:'inconclusive', reason:'Constraint relaxation trials could not be completed.' });
        } finally {
          if (revision.current === requested) setAnalysisStatus('');
        }
      }
    } catch (error) {
      if (revision.current === requested) {
        setStatus(error.message);
        if (error.configuration) setInvalid({ id: cellId(error.configuration), message: error.message });
      }
    } finally {
      if (revision.current === requested) setPending(false);
    }
  }

  const currentSheets = useMemo(() => {
    if (!book) return [];
    if (optimizedView && result?.outcome.optimized && !stale) {
      const choices = result.model.variables.map((item,index) => ({ ...item, value: result.outcome.optimized.variables[index] }));
      return recalculate(workingSheets([...confirmed, ...choices]));
    }
    return recalculate(workingSheets([...confirmed, ...draft]));
  }, [book, confirmed, draft, optimizedView, result, stale]);
  async function requestAdvice() {
    const version = revision.current;
    const adviceVersion = ++adviceRevision.current;
    if (projectState.current.pending || saveBusy.current) return;
    setAdvisor(current => ({ ...current, pending: true }));
    const context={managementObjective:managementObjective.trim(),objective:(result.interpretation?.objective || result.objectiveLabel || result.objectiveRef.cell).slice(0,150),
      direction:result.model.direction,evidence:advisorEvidence(result,assessment)};
    try {
      const hosted = import.meta.env.MODE === 'alpha';
      if (hosted) {
        const session = await fetch('/api/platform/navigator/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        if (!session.ok) throw Error('The Guest session is temporarily unavailable.');
      }
      const advisorRoute = hosted ? '/api/platform/optimization/management-perspective' : '/api/optimization/management-perspective';
      const response = await fetch(advisorRoute, { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(hosted ? { ...context, requestId: crypto.randomUUID() } : context) });
      const body = await response.json().catch(()=>null);
      if (!response.ok || !Array.isArray(body?.sections)) throw Error(body?.error || 'The AI service is unavailable.');
      if (version === revision.current && adviceVersion === adviceRevision.current) { dirty.current = true; setAdvisor({ sections: body.sections }); }
    } catch (error) {
      if (version === revision.current && adviceVersion === adviceRevision.current) {
        setAdvisor(current => ({ ...current, pending:false, error:error.message || 'Advisor unavailable.',fallback:advisorFallback(context) }));
      }
    }
  }

  return <>
    <EngentHeader logoUrl={logo} pageName="Optimization Coach" status="Guest"
      navigation={<a href="https://www.engentlabs.com/explore">Explore Tools</a>}/>
    <main className="engent-workspace optimization-workspace" onPointerDown={event => {
      if (!event.target.closest('.mapping-table, .optimization-prompt, .configuration-confirm, [aria-label="Remap selected references"], [data-workspace-panel="model"], [data-layout-control], [data-project-operation]')) {
        if (editor && !editor.adding || batch) cancelEdit();
        setSelected([]);
      }
    }} onKeyDownCapture={event => {
      if (event.key === 'Escape' && (editor || batch || selected.length) && !event.target.closest('.mapping-entry select, .worksheet-inline-edit, [aria-label="Formula / value"]')) { event.preventDefault(); event.stopPropagation(); cancelEdit(); setSelected([]); }
      if (event.key === 'Enter' && batch && event.target.closest('.sheet-scroll')) {
        event.preventDefault(); event.stopPropagation(); finishBatch();
      }
    }}>
      <div className="workbench-top project-toolbar">
        <div className="project-heading">
          <h1>Optimization Coach</h1>
          <p className="project-status" role="status" aria-label="Project status">
            <strong>{projectName || 'Untitled project'}</strong>{' · '}
            {book ? (dirty.current ? 'Unsaved changes' : 'Saved') : 'No project loaded'}
            {projectState.current.pending && ' · Pending edits'}
          </p>
        </div>
        <div className="toolbar project-actions" data-project-operation>
          <div className="project-file-actions" role="group" aria-label="Project files">
            <IconAction icon="plus" label="New" tooltip="Start a new project" disabled={saving} onClick={() => replaceProject(resetProject)}>New</IconAction>
            <IconAction icon="folderOpen" label="Open Project" tooltip="Open a saved project JSON file" disabled={saving} onClick={chooseProject}>Open</IconAction>
            <IconAction icon="save" label="Save Project" tooltip="Save changes to the current project file" disabled={!book} aria-disabled={saving || undefined} onClick={() => saveProject(false)}>Save</IconAction>
            <IconAction icon="saveAs" label="Save As" tooltip="Save project as a new file" disabled={!book} aria-disabled={saving || undefined} onClick={() => saveProject(true)}>Save As</IconAction>
          </div>
          <div className="export-actions" role="group" aria-label="Project exports">
            <IconAction icon="spreadsheet" label="Export Excel" tooltip="Export the current optimization results to Excel" disabled={!result?.outcome.optimized || stale || projectState.current.pending || Boolean(analysisStatus)} onClick={() => exportCurrent('excel')}>Export Excel</IconAction>
            <IconAction icon="document" label="Export PDF decision report" tooltip="Print or save the current decision report as PDF" disabled={!result?.outcome.optimized || stale || projectState.current.pending || Boolean(analysisStatus)} onClick={() => exportCurrent('pdf')}>Export PDF</IconAction>
          </div>
          <input ref={localFile} hidden type="file" aria-label="Local project file" accept=".json" onChange={event => {
            const file = event.target.files[0]; event.target.value = ''; loadProjectFile(file);
          }}/>
        </div>
      </div>
      <div className="workbench-top">
        <div className={book ? 'file-line' : 'file-line optimization-start'} data-project-operation>
          <IconAction icon="upload" label="Upload Economic Model" disabled={saving}
            aria-describedby={book ? undefined : 'optimization-workbook-hint'}
            onClick={() => { if (projectState.current.pending) showPendingEdits(); else upload.current.click(); }}>
            {!book && 'Upload Economic Model'}
          </IconAction>
          <input ref={upload} aria-label="Import Excel workbook" hidden type="file" accept=".xlsx" onChange={load}/>
          {book ? <>
            <span>{book.name}</span><small>{draft.length ? 'Corrections pending' : stale ? 'Model changed' : 'Model loaded'}</small>
          </> : <p id="optimization-workbook-hint">Use an Excel workbook (.xlsx) with cells for your objective, decision variables, and constraints.</p>}
        </div>
        {book && <div className="view-switch workspace-views" role="group" aria-label="Workbook views">
          {Object.entries(stages).map(([key,[title]]) => <button key={key} type="button"
            aria-pressed={stage === key} onClick={() => go(key)}>{title}</button>)}
        </div>}
      </div>
      {replacement && <dialog ref={replacementDialog} aria-label="Unsaved project changes" data-project-operation
        onCancel={event=>{ event.preventDefault(); if (!saving) setReplacement(null); }}>
        <p>Save changes before replacing this project?</p>
        <button type="button" disabled={saving} onClick={async () => {
          if (await saveProject(false)) { setReplacement(null); replacement(); }
        }}>Save</button>
        <button type="button" disabled={saving} onClick={()=>{
          if (projectState.current.pending) { setReplacement(null); showPendingEdits(); return; }
          setReplacement(null); replacement();
        }}>Discard</button>
        <button type="button" disabled={saving} onClick={()=>setReplacement(null)}>Cancel</button>
      </dialog>}
      {status && <p role="status">{status}</p>}
      {book && <div className="workbench mapped-workspace" ref={modelLayout.workspace}>
        <div className="workspace-group" data-group="model" style={modelLayout.style}>
          <div className="workspace-controls">
            <Configuration shown={Boolean(panels.model)} toggle={() => togglePair('model')} config={config} sheets={book.sheets} editor={editor} batch={batch} begin={begin} select={select} selectMany={selectMany} editError={editError}
              onChange={changePrompt} onConfirm={confirm} onCancel={cancelEdit} clearBound={clearBound} startBatch={startBatch} finishBatch={finishBatch}
              canBatch={selected.length > 1 && selected.every(item => refsOf(item.ref).length === 1)}
              selected={selected.map(item => item.id)} primary={primary} invalid={invalid} remove={(key, index) =>
                update({ ...config, [key]: config[key].filter((_, i) => i !== index) })}
              undo={undo} canUndo={Boolean(history.length)} pending={pending || worksheetPending} run={run} runReady={Boolean(config.objective.length && config.variables.length && config.constraints.every(row=>row.right!=null) && (!result || stale) && !projectState.current.pending && !pending && !invalid)}>
              {editor?.adding && <MappingPrompt editor={editor} sheets={book.sheets} onChange={changePrompt} onConfirm={confirm}
                onCancel={cancelEdit} error={editError}/>}
            </Configuration>
          </div>
          <div className="workspace-output">
            <Worksheet edit={worksheetEdit} setEdit={setWorksheetEdit} key={book.id} shown={Boolean(panels.model)} toggle={() => togglePair('model')} readOnly={optimizedView} viewAvailable={Boolean(result?.outcome.optimized) && !stale}
              onViewChange={setOptimizedView} layoutChanged={modelLayout.changed} resetLayout={modelLayout.reset}
              sheets={currentSheets} mapping={Boolean(batch) || referenceFields.includes(editor?.field)}
              navigation={navigation} roles={roles} highlights={batch ? batch.replacements : editor && referenceFields.includes(editor.field) ? promptRefs : selected.flatMap(item => refsOf(item.ref))}
              onPick={pick}
              onSheetChange={sheet => {
                if (editor?.adding && referenceFields.includes(editor.field)) changePrompt({ sheet });
                else setNavigation({ sheet });
              }}
              corrections={draft.length} onCorrection={(ref, correction) => {
                const next = [...draft, { ...ref, ...correction }];
                if (correction.formula !== undefined) {
                  const recalculated = recalculate(workingSheets([...confirmed, ...next]));
                  const edited = recalculated.find(sheet => sheet.name === ref.sheet).cells[ref.cell];
                  if (edited.recalculationError) throw Error(edited.recalculationError);
                }
                setDraft(next);
              }}
              onUndo={() => { setDraft(draft.slice(0, -1)); }}
              onDiscard={() => { setDraft([]); }}
              onConfirm={() => { dirty.current = true; setConfirmed([...confirmed, ...draft]); setDraft([]); invalidate(); }}/>
            {panels.model && <button type="button" className="model-resize-corner" data-layout-control
              aria-label="Resize workspace width and height" data-tooltip="Resize width and height. Use arrow keys or drag."
              onKeyDown={modelLayout.cornerKeys} {...modelLayout.pointer('corner')}/>}
          </div>
          {panels.model && <div className="optimization-divider" data-layout-control role="separator" aria-label="Resize model panels"
            data-tooltip="Adjust panel widths. Use Left or Right arrow, or drag."
            aria-orientation="vertical" aria-valuenow={modelLayout.dividerPercent} tabIndex={0}
            onDoubleClick={modelLayout.resetDivider}
            onKeyDown={modelLayout.dividerKeys} {...modelLayout.pointer('divider')}/>}
        </div>
        <div className="optimization-results-row">{(stale || worksheetPending) && result && <p role="status">{worksheetPending ? 'Finish or cancel the worksheet edit and resolve pending corrections to view results.' : 'Previous optimization results are stale. Run optimization again.'}</p>}<AnalysisPanels result={stale || worksheetPending ? null : result} primary={primary} open={panels} toggle={togglePair} assessment={assessment} analysisStatus={analysisStatus} actions={actions} setActions={value => { dirty.current = true; setActions(value); setActionsReview(false); }} advisor={advisor} managementObjective={managementObjective} setManagementObjective={value => {
          dirty.current = true; adviceRevision.current++; setManagementObjective(value); setAdvisor({});
        }} requestAdvice={requestAdvice} actionsReview={actionsReview}/></div>
      </div>}
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
