import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { columnName } from './workbook.js';
import { addressOf, createAnalysis, keyOf } from './mapped-analysis.js';
import { checkWorkbook, editedSheets, prepareEdit } from './workbook-state.js';
import { downloadWorkbook } from './workbook-export.js';
import IconAction from './IconAction.jsx';
import { ExportActions, WorkspaceViews } from './WorkspaceToolbar.jsx';
import Configuration from './Configuration.jsx';
import { carryReview } from './configuration-review.js';
import { matchMappingCells } from './mapping-selection.js';
import { planRelatedMappings } from './variable-pairing.js';
import { replaceInputs, trackPrimary, validateUniqueInputs } from './mapping-transaction.js';
import { applyScenarioMappings, planScenarioColumn, planScenarioMappings } from './scenario-pairing.js';
import { inRectangle, useGridDrag } from './grid-selection.js';
import { formatExcelValue } from './excel-display.js';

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

export default function MappedWorkspace({ sheets, project, update, file, bytes, onCorrectionPending, upload }) {
  const [tab, setTab] = useState('Economic Model');
  const [sheetName, setSheetName] = useState(() => {
    const mappedSheet = project.mapping.variables.find(({ input }) => input)?.input.sheet;
    return sheets.some(({ name }) => name === mappedSheet) ? mappedSheet : sheets[0].name;
  });
  const [selection, setSelection] = useState([]);
  const [anchor, setAnchor] = useState(null);
  const [mode, setMode] = useState('read');
  const editing = mode === 'mapping';
  const correcting = mode === 'correction';
  const [targets, setTargets] = useState([]);
  const [preview, setPreview] = useState(null);
  const [activePanel, setActivePanel] = useState(null);
  const [history, setHistory] = useState([]);
  const review = project.review ?? [];
  const [corrections, setCorrections] = useState([]);
  const [pendingEdits, setPendingEdits] = useState(null);
  const [exitCorrection, setExitCorrection] = useState(false);
  const [split, setSplit] = useState(50);
  const [correctionSplit, setCorrectionSplit] = useState(25);
  const [columnWidths, setColumnWidths] = useState({});
  const columnDrag = useRef(null);
  const [stale, setStale] = useState(false);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const hasPending = correcting && Boolean(pendingEdits || edit !== null);
  useEffect(() => {
    onCorrectionPending(hasPending);
    if (!hasPending) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); onCorrectionPending(false); };
  }, [hasPending, onCorrectionPending]);
  const reference = project.reference ?? 0;
  const [trial, setTrial] = useState({});
  const [decision, setDecision] = useState(0);
  const [curveKey, setCurveKey] = useState('');
  const [narrative, setNarrative] = useState(false);
  const draftProject = useMemo(() => pendingEdits ? { ...project, edits: pendingEdits } : project, [project, pendingEdits]);
  const validation = useValidation(sheets, draftProject);
  const { current } = validation;
  const analysis = stale || correcting ? null : validation.analysis;
  const selected = selection.at(-1);
  const sheet = validation.sheets.find((item) => item.name === sheetName);
  const selectionKeys = new Set(selection.map(keyOf));
  const sheetDrag = useGridDrag('[data-sheet-row]', (first, last) => {
    choose(Number(last.dataset.sheetRow), Number(last.dataset.sheetCol), { shiftKey: true },
      { sheet: sheetName, row: Number(first.dataset.sheetRow), col: Number(first.dataset.sheetCol) });
  });
  const setMapping = (mapping, confirmed = false, nextReview = []) => {
    setNarrative(false); setTrial({}); setDecision(0); setError('');
    update({ ...project, mapping, confirmed, reference: 0, review: nextReview });
  };
  function choose(row, col, event, start = anchor) {
    if (correcting && edit !== null) { setError('Apply the cell edit or press Escape to clear it.'); return; }
    const ref = { sheet: sheetName, cell: columnName(col) + row };
    let next;
    if (event.shiftKey && start?.sheet === sheetName) {
      const locations = [];
      const rowLow = Math.min(row, start.row), rowHigh = Math.max(row, start.row);
      const colLow = Math.min(col, start.col), colHigh = Math.max(col, start.col);
      if ((rowHigh - rowLow + 1) * (colHigh - colLow + 1) > 500) { setError('Select up to 500 cells.'); return; }
      for (let r = rowLow; r <= rowHigh; r++) for (let c = colLow; c <= colHigh; c++)
        locations.push({ sheet: sheetName, cell: columnName(c) + r });
      next = locations;
    } else next = [ref];
    setSelection(next);
    if (!event.shiftKey) setAnchor({ sheet: sheetName, row, col });
    setEdit(null);
    selectSource(next, event.shiftKey);
  }
  const resolve = (ref) => !ref ? undefined : current ? current.get(ref)
    : validation.sheets.find(({ name }) => name === ref.sheet)?.cells[ref.cell]?.value;
  const inspect = (ref) => ref && validation.sheets.find(({ name }) => name === ref.sheet)?.cells[ref.cell];
  const selectedCell = inspect(selected);
  function clearSelection() {
    setTargets([]); setSelection([]); setAnchor(null); setPreview(null); setError('');
  }
  function chooseTarget(target, event, registry, start = targets[0]) {
    if (preview) { setError('Review or cancel the current mapping first.'); return; }
    const first = start;
    const sameTable = first?.table && first.table === target.table;
    if (event?.shiftKey && sameTable) {
      const rowLow = Math.min(first.row, target.row), rowHigh = Math.max(first.row, target.row);
      const colLow = Math.min(first.col, target.col), colHigh = Math.max(first.col, target.col);
      const picks = [];
      for (let r = rowLow; r <= rowHigh; r++) for (let c = colLow; c <= colHigh; c++) {
        const next = registry.get(target.table + ':' + r + ':' + c);
        if (!next) { setError('Select a range containing only mapping cells.'); return; }
        picks.push(next);
      }
      setTargets(picks);
    } else setTargets([target]);
    setTab('Economic Model'); setSelection([]); setAnchor(null); setPreview(null); setError(''); setEdit(null);
  }
  function chooseColumn(cells, heading) {
    if (preview) { setError('Review or cancel the current mapping first.'); return; }
    if (!cells.length) { chooseTarget(heading); return; }
    clearSelection();
    setTargets(cells.map((item, i) => ({ ...item, row: i + 1, heading })));
    setTab('Economic Model');
  }
  function changeMapping(mapping, nextReview = carryReview(review, project.mapping, mapping), remapped = false) {
    setHistory((prior) => [...prior.slice(-29), { ...project, review }]);
    const next = remapped ? trackPrimary(project.mapping, mapping, project.confirmed)
      : { ...mapping, primaryChosen: mapping.primaryChosen ?? project.confirmed };
    setMapping(next, false, nextReview);
    clearSelection();
  }
  function patchAssignments(assignments) {
    const replacements = [];
    const next = assignments.reduce((mapping, { target, ref }) => {
      if (!ref) {
        if (target.required) throw Error('This mapping needs an Excel cell.');
      } else {
        const value = resolve(ref);
        const valid = target.type === 'label' ? typeof value === 'string' && value.trim()
          : Number.isFinite(value) && (!['decision', 'variable'].includes(target.type) || inspect(ref)?.formula === undefined);
        if (!valid) throw Error(target.title + ': select ' + (target.type === 'label' ? 'an Excel text cell.'
          : ['decision', 'variable'].includes(target.type) ? 'a controllable numerical input cell.' : 'a numerical Excel cell.'));
      }
      if (!target.inputTarget) return target.patch(mapping, ref);
      replacements.push({ ...target.inputTarget, ref });
      return mapping;
    }, project.mapping);
    const result = replacements.length ? replaceInputs(next, replacements) : next;
    validateUniqueInputs(result);
    return result;
  }
  function applyExplicit(plan) {
    const explicit = new Set(plan.assignments.map(({ target }) => target.id));
    const headers = plan.assignments.filter(({ target, ref }) => target.scenarioHeader !== undefined && ref &&
      keyOf(target.ref) !== keyOf(ref)).map(({ target }) => target.scenarioHeader);
    const related = { stage: 'suggestions', batch: plan.batch, anchorIds: plan.anchorIds, before: project.mapping,
      mapping: plan.mapping, explicit, headers, variableSuggestions: plan.suggestions };
    const scenarioPlan = relatedScenarios(related, []);
    const cleared = new Set([...plan.cleared, ...scenarioPlan.cleared]);
    changeMapping(plan.mapping, [...new Set([...review, ...plan.review, ...scenarioPlan.review])].filter((id) => !cleared.has(id)), true);
    const accepted = plan.suggestions.map(({ id }) => id);
    const scenarios = relatedScenarios(related, accepted);
    if (plan.suggestions.length || scenarios.suggestions.length) setPreview({ ...related, scenarios,
      accepted: [...accepted, ...scenarios.suggestions.map(({ id }) => id)] });
  }
  function applyRelatedVariables(plan, accepted) {
    const approved = plan.variableSuggestions.filter(({ id }) => accepted.includes(id));
    const replacements = approved.filter(({ inputTarget }) => inputTarget).map(({ inputTarget, ref }) => ({ ...inputTarget, ref }));
    const next = approved.filter(({ inputTarget }) => !inputTarget)
      .reduce((mapping, { patch, ref }) => patch(mapping, ref), plan.mapping);
    return replacements.length ? replaceInputs(next, replacements) : next;
  }
  function relatedScenarios(plan, accepted) {
    const mapping = applyRelatedVariables(plan, accepted);
    const scenarioPlan = planScenarioMappings(plan.before, mapping, validation.sheets, resolve, plan.explicit);
    const columnSuggestions = plan.headers.flatMap((index) =>
      planScenarioColumn(mapping, index, validation.sheets, resolve, plan.explicit));
    const byId = new Map([...scenarioPlan.suggestions, ...columnSuggestions].map((item) => [item.id, item]));
    return { ...scenarioPlan, suggestions: [...byId.values()],
      review: [...new Set([...scenarioPlan.review, ...columnSuggestions.map(({ id }) => id)])] };
  }
  function toggleSuggestion(id) {
    try {
      const accepted = preview.accepted.includes(id) ? preview.accepted.filter((item) => item !== id) : [...preview.accepted, id];
      const scenarios = relatedScenarios(preview, accepted);
      const retained = new Set(scenarios.suggestions.filter((item) => preview.scenarios.suggestions.some((previous) =>
        item.id === previous.id && keyOf(item.ref) === keyOf(previous.ref))).map((item) => item.id));
      const variableIds = new Set(preview.variableSuggestions.map((item) => item.id));
      setPreview({ ...preview, scenarios, accepted: accepted.filter((item) => variableIds.has(item) || retained.has(item)) });
      setError('');
    } catch (failure) { setError(failure.message); }
  }
  function applyPreview(singleId) {
    if (preview.stage === 'explicit') { applyExplicit(preview); return; }
    try {
      const accepted = singleId ? [singleId] : preview.accepted;
      if (!accepted.length) { clearSelection(); return; }
      const scenarios = relatedScenarios(preview, accepted);
      const approvedScenarios = scenarios.suggestions.filter(({ id, ref }) => accepted.includes(id) &&
        preview.scenarios.suggestions.some((item) => item.id === id && keyOf(item.ref) === keyOf(ref)));
      const mapping = applyScenarioMappings(applyRelatedVariables(preview, accepted), approvedScenarios);
      validateUniqueInputs(mapping);
      const resolved = new Set([...preview.variableSuggestions.filter(({ id }) => accepted.includes(id)).map(({ id }) => id),
        ...approvedScenarios.map(({ id }) => id), ...scenarios.cleared]);
      changeMapping(mapping, [...new Set([...review, ...scenarios.review])].filter((id) => !resolved.has(id)), true);
    } catch (failure) { setError(failure.message); }
  }
  function propose(assignments, batch = false) {
    const mapping = patchAssignments(assignments);
    const related = planRelatedMappings(assignments, mapping, validation.sheets, resolve);
    const plan = { ...related, assignments, mapping, stage: 'explicit', batch, anchorIds: assignments.map(({ target }) => target.id) };
    if (batch) setPreview(plan);
    else applyExplicit(plan);
  }
  function selectSource(refs, extended) {
    if (!editing || !targets.length || preview) return;
    if (targets.length === 1 && refs.length === 1 && !targets[0].heading) {
      try { propose([{ target: targets[0], ref: refs[0] }]); }
      catch (failure) { setError(failure.message); }
      return;
    }
    if (refs.length !== targets.length && !extended) return;
    try {
      const assignments = matchMappingCells(targets, refs);
      propose(assignments, true);
      setError('');
    } catch (failure) { setError(failure.message); }
  }
  function undo() {
    const snapshot = history.at(-1);
    if (!snapshot) return;
    update({ ...project, mapping: snapshot.mapping, confirmed: snapshot.confirmed, reference: snapshot.reference, review: snapshot.review });
    setNarrative(false); setTrial({}); setDecision(0);
    setHistory((prior) => prior.slice(0, -1));
    clearSelection();
  }
  function toggleEditing() {
    if (correcting) return;
    setMode(editing ? 'read' : 'mapping');
    setEdit(null);
    clearSelection();
  }
  function toggleCorrection() {
    if (editing) return;
    if (correcting) {
      if (pendingEdits || edit !== null) setExitCorrection(true);
      else finishCorrection();
      return;
    }
    setCorrectionSplit(25);
    setMode('correction');
    setError('');
  }
  function finishCorrection() {
    setPendingEdits(null); setCorrections([]); setEdit(null); setExitCorrection(false);
    setMode('read'); setError('');
  }
  function correctionEdits() {
    const edits = pendingEdits ?? project.edits;
    return edit === null || !selected ? edits : [...edits.filter((item) => keyOf(item) !== keyOf(selected)), prepareEdit(selected, edit)];
  }
  useEffect(() => {
    const escape = (event) => {
      if (event.key !== 'Escape' || (!targets.length && !selection.length && !preview)) return;
      event.preventDefault();
      if (correcting && edit !== null) { setEdit(null); setError(''); return; }
      setTargets([]); setSelection([]); setAnchor(null); setPreview(null); setError('');
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [targets.length, selection.length, correcting, edit, preview]);
  function applyEdit(event) {
    event.preventDefault();
    if (!correcting || !selected || edit === null) return;
    const edits = correctionEdits();
    try {
      checkWorkbook(sheets, edits);
      setCorrections((prior) => [...prior.slice(-29), pendingEdits]);
      setPendingEdits(edits);
      setEdit(null);
      setError('');
    } catch (failure) { setError(failure.message); }
  }
  function undoCorrection() {
    if (!corrections.length) return;
    setPendingEdits(corrections.at(-1));
    setCorrections((prior) => prior.slice(0, -1));
    setEdit(null); setError('');
  }
  function confirmCorrections() {
    try {
      const edits = correctionEdits();
      if (edits === project.edits) { finishCorrection(); return; }
      const checked = checkWorkbook(sheets, edits);
      let mappingError;
      if (project.confirmed) {
        try { createAnalysis(checked.engine, checked.sheets, project.mapping); }
        catch (failure) { mappingError = failure.message; }
      }
      update({ ...project, edits, confirmed: project.confirmed && !mappingError });
      setStale(project.confirmed && !mappingError); setNarrative(false); setTrial({});
      finishCorrection();
      if (mappingError) setError('Review configuration: ' + mappingError);
    } catch (failure) { setError(failure.message); }
  }
  function refreshAnalysis() {
    if (validation.mappingError) { setError(validation.mappingError); return; }
    setStale(false); setMode('read'); setEdit(null); setTab('Scenario Results'); setError('');
  }
  function confirm() {
    try {
      if (!validation.engine) throw Error(validation.workbookError);
      if (!(project.mapping.primaryChosen ?? project.confirmed) || !project.mapping.objective.cells[0]) {
        throw Error('Select a valid primary objective in Edit Mappings.');
      }
      if (review.length) throw Error('Resolve the highlighted mapping relationships before confirming.');
      validateUniqueInputs(project.mapping);
      createAnalysis(validation.engine, validation.sheets, project.mapping);
      setMapping({ ...project.mapping, primaryChosen: true }, true);
      setStale(false);
      setMode('read'); setEdit(null);
      setTab('Scenario Results');
    } catch (failure) { setError(failure.message); }
  }
  async function exportModel(includeResults) {
    try {
      if (correcting) return;
      if (!current && project.edits.length) throw Error(validation.workbookError);
      if (includeResults && !analysis) throw Error('Confirm a valid analysis setup before exporting results.');
      await downloadWorkbook(bytes, project.edits, validation, includeResults ? analysis : null, reference, file.name);
      setError('');
    } catch (failure) { setError(failure.message); }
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
  const clampWidth = (width) => Math.min(1200, Math.max(28, Math.round(width)));
  const widths = Array.from({ length: colCount }, (_, i) => {
    const column = i + 1;
    const declared = sheet.widths?.find(({ first, last }) => first <= column && last >= column);
    return columnWidths[sheetName]?.[i] ?? clampWidth((declared?.width ?? sheet.defaultWidth ?? 8.43) * 7 + 5);
  });
  function setColumnWidth(i, width) {
    setColumnWidths((prior) => ({ ...prior, [sheetName]: { ...prior[sheetName], [i]: clampWidth(width) } }));
  }

  const exportToolbar = document.getElementById('scenario-project-exports');
  const selectedPoints = sheetDrag.extension
    ? sheetDrag.extension.map((node) => ({ table: sheetName, row: Number(node.dataset.sheetRow), col: Number(node.dataset.sheetCol) }))
    : [selection[0], selected].map((ref) => {
      if (!ref || ref.sheet !== sheetName) return null;
      const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(ref.cell);
      return { table: sheetName, row: Number(row), col: [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) };
    });
  const proportion = correcting ? correctionSplit : split;
  function resize(value) {
    const updateSplit = correcting ? setCorrectionSplit : setSplit;
    updateSplit(Math.min(70, Math.max(20, value)));
  }
  const activatePanel = (event) => setActivePanel(event.target.closest('[data-workspace-panel]')?.dataset.workspacePanel ?? null);
  return <div className="workbench mapped-workspace" data-correcting={correcting} data-active-panel={activePanel}
    onPointerDownCapture={activatePanel} onFocusCapture={activatePanel}
    style={{ '--config-share': proportion + 'fr', '--model-share': (100 - proportion) + 'fr' }}>
    {exportToolbar && createPortal(<ExportActions onModel={!correcting && (current || !project.edits.length) ? () => exportModel(false) : undefined}
      onAnalysis={analysis ? () => exportModel(true) : undefined}/>, exportToolbar)}
    {upload}
    <div className="configuration-stack">
      <Configuration project={project} resolve={resolve} inspect={inspect} editing={editing} correcting={correcting} toggle={toggleEditing}
        focus={targets} choose={chooseTarget} chooseColumn={chooseColumn} preview={preview}
        applyPreview={applyPreview} cancelPreview={clearSelection} review={review}
        toggleSuggestion={toggleSuggestion} retainAssumption={() => {
          const target = targets[0];
          if (targets.length !== 1 || !target?.scenario || !Number.isFinite(resolve(target.ref))) return;
          changeMapping(project.mapping, review.filter((id) => id !== target.id));
        }}
        clear={() => {
          try { propose([{ target: targets[0], ref: null }]); } catch (failure) { setError(failure.message); }
        }}
        undo={undo} canUndo={history.length > 0} change={changeMapping}
        confirm={confirm} canCalculate={Boolean(validation.engine)} error={!correcting && (error || validation.workbookError || validation.mappingError || viewError)}/>
      {analysis && <section><div className="mapping-heading exploration-heading"><h2>What-If Analysis</h2>
        <IconAction icon="reset" label="Reset exploration" disabled={!Object.keys(trial).length} onClick={() => setTrial({})}/></div>
        <label>Load scenario<select value={reference} onChange={(event) => {
          update({ ...project, reference: Number(event.target.value) }); setTrial({}); setNarrative(false);
        }}>
          {analysis.scenarios.map(({ title }, i) => <option key={i} value={i}>{title}</option>)}</select></label>
        {!analysis.proposed && <label>Explore decision<select value={decision} onChange={(event) => { setDecision(Number(event.target.value)); setTrial({}); }}>
          {analysis.alternatives.map(({ title }, i) => <option key={i} value={i}>{title}</option>)}</select></label>}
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
    <div className="workspace-divider" role="separator" aria-label="Resize workspace panels" aria-orientation="vertical"
      aria-valuemin={20} aria-valuemax={70} aria-valuenow={proportion} tabIndex={0}
      onPointerDown={(event) => { if (event.button === 0) { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); } }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const box = event.currentTarget.parentElement.getBoundingClientRect();
        resize((event.clientX - box.left) / box.width * 100);
      }} onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault(); resize(proportion + (event.key === 'ArrowLeft' ? -3 : 3));
      }}/>
    <WorkspaceViews active={tab} analysis={analysis} onSelect={(view) => { setTab(view); setCurveKey(''); }}/>
    <div className="output-panel">
      <section data-workspace-panel={tab === 'Economic Model' ? 'model' : undefined}>
        {tab === 'Economic Model' && <>
          <form className="data-model-toolbar" onSubmit={applyEdit}>
          <h2>Data &amp; Model</h2>
          <select aria-label="Worksheet" title={sheetName} value={sheetName} onChange={(event) => {
            if (correcting && edit !== null) { setError('Apply the cell edit or press Escape to clear it.'); return; }
            setSheetName(event.target.value); setSelection([]); setEdit(null);
          }}>
            {validation.sheets.map(({ name }) => <option key={name}>{name}</option>)}</select>
            <output aria-label="Selected cell">{selected?.cell ?? '—'}</output>
            <input aria-label="Formula / value" readOnly={!correcting || !selected || selection.length !== 1} value={edit ?? (selectedCell?.formula !== undefined
              ? '=' + selectedCell.formula.replace(/^=/, '') : selectedCell?.value ?? '')} onChange={(event) => setEdit(event.target.value)}/>
            <IconAction icon="reset" label="Undo model correction" disabled={!correcting || !corrections.length} onClick={undoCorrection}/>
            <IconAction icon="pencil" label="Correct Model" aria-pressed={correcting} disabled={editing} onClick={toggleCorrection}/>
            {correcting && edit !== null && <IconAction icon="check" label="Apply model edit" type="submit"/>}
          </form>
          <div className="sheet-scroll" role="region" aria-label="Worksheet cells" tabIndex={0}
            data-dragging={Boolean(sheetDrag.extension)} {...sheetDrag.handlers}>
            <table className="sheet-grid" style={{ width: widths.reduce((sum, width) => sum + width, 46), minWidth: 0 }}>
              <colgroup><col style={{ width: 46 }}/>{widths.map((width, i) => <col key={i} style={{ width }}/>)}</colgroup>
              <thead><tr><th>Row</th>{widths.map((width, i) => <th scope="col" key={i}>{columnName(i + 1)}
                <span className="column-resize" role="separator" tabIndex={0} aria-orientation="vertical"
                  aria-label={'Resize column ' + columnName(i + 1)} aria-valuemin={28} aria-valuemax={1200} aria-valuenow={width}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.preventDefault(); event.stopPropagation();
                    columnDrag.current = { x: event.clientX, width }; event.currentTarget.setPointerCapture(event.pointerId);
                  }} onPointerMove={(event) => {
                    if (columnDrag.current && event.currentTarget.hasPointerCapture(event.pointerId))
                      setColumnWidth(i, columnDrag.current.width + event.clientX - columnDrag.current.x);
                  }} onLostPointerCapture={() => { columnDrag.current = null; }} onKeyDown={(event) => {
                    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                    event.preventDefault(); setColumnWidth(i, width + (event.key === 'ArrowLeft' ? -8 : 8));
                  }}/></th>)}</tr></thead>
              <tbody>{Array.from({ length: rowCount }, (_, row) => <tr key={row}><th scope="row">{row + 1}</th>
                {Array.from({ length: colCount }, (_, col) => {
                  const cell = columnName(col + 1) + (row + 1), ref = { sheet: sheetName, cell };
                  const value = fmt(resolve(ref));
                  const range = inRectangle(...selectedPoints, sheetName, row + 1, col + 1);
                  return <td key={col} aria-label={cell + (value ? ' ' + value : '')} data-cell={cell}
                    data-sheet-row={row + 1} data-sheet-col={col + 1} data-range={range ?? undefined}
                    tabIndex={selected?.sheet === sheetName ? selected.cell === cell ? 0 : -1 : cell === 'A1' ? 0 : -1}
                    aria-selected={selectionKeys.has(keyOf(ref))} onClick={(event) => choose(row + 1, col + 1, event)}
                    onKeyDown={(event) => {
                      if (['Enter', ' '].includes(event.key)) { event.preventDefault(); choose(row + 1, col + 1, event); return; }
                      const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
                      if (!step) return;
                      const r = row + 1 + step[0], c = col + 1 + step[1];
                      if (r < 1 || r > rowCount || c < 1 || c > colCount) return;
                      event.preventDefault();
                      choose(r, c, event);
                      event.currentTarget.closest('table').querySelector('[data-cell="' + columnName(c) + r + '"]')?.focus();
                    }}>{resolve(ref) === null ? value : formatExcelValue(resolve(ref), sheet.cells[cell]?.format)}</td>;
                })}</tr>)}</tbody>
            </table>
          </div>
          {correcting && <div className="configuration-confirm model-confirm">
            {error && <p role="alert" className="configuration-error">{error}</p>}
            {exitCorrection && <div className="correction-exit" role="group" aria-label="Pending model corrections">
              <span>Pending corrections</span>
              <button onClick={confirmCorrections}>Confirm corrections</button>
              <button onClick={finishCorrection}>Discard corrections</button>
              <button onClick={() => setExitCorrection(false)}>Continue correcting</button>
            </div>}
            <IconAction icon="check" label="Confirm Model Corrections" onClick={confirmCorrections}/>
          </div>}
        </>}
        {stale && project.confirmed && <p className="model-stale">Analysis is stale after a model correction.{' '}
          <button onClick={refreshAnalysis}>Refresh analysis</button></p>}
        {tab === 'Scenario Results' && analysis && <Results analysis={analysis}/>}
        {tab === 'Decision Exploration' && analysis && <p>Use the decision input trial values in What-If Analysis to evaluate changes to the proposed decision. Comparison across predefined alternatives is unavailable in this configuration.</p>}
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
        <h2>Management Actions</h2>
        <button onClick={() => setNarrative(true)}>Generate mock management narrative</button>
        {narrative && <Narrative analysis={analysis} reference={reference}/>}
      </section>}
    </div>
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
      <div className={'bar' + (!analysis.proposed && preferred.includes(j) ? ' best-bar' : '')} style={{ background: colors[j % colors.length],
        left: Math.min(x(values[0]), x(0)) + '%', width: Math.abs(x(values[0]) - x(0)) + '%' }}/></div>)}</div>)}</figure>
    <div className="table-wrap"><table><thead><tr><th>Scenario</th>{!analysis.proposed && <th>Decision</th>}
      {analysis.measures.map(({ title }, i) => <th key={i}>{title}</th>)}
      {analysis.variables.filter(({ indicator }) => indicator).map(({ title, key }) => <th key={key}>{title}</th>)}{!analysis.proposed && <th>Preference</th>}</tr></thead>
      <tbody>{analysis.rows.flatMap(({ scenario, entries, preferred }, i) => entries.map(({ values, indicators }, j) =>
        <tr key={i + '-' + j} className={!analysis.proposed && preferred.includes(j) ? 'preferred' : ''}><th scope="row">{scenario.title}</th>{!analysis.proposed && <td>{analysis.alternatives[j].title}</td>}
          {values.map((value, k) => <td key={k}>{fmt(value)}</td>)}{Object.entries(indicators).map(([key, value]) => <td key={key}>{fmt(value)}</td>)}
          {!analysis.proposed && <td>{preferred.includes(j) ? preferred.length > 1 ? 'Tie' : 'Preferred' : '—'}</td>}</tr>))}</tbody></table></div></>;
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
    <p>{analysis.proposed ? 'Sampled objective range: ' + fmt(min) + ' to ' + fmt(max)
      : analysis.alternatives.map(({ title }, i) => title + ' sampled downside ' + fmt(curve.downside[i])).join(' · ')}.</p>
    {!analysis.proposed && <p>Boundary indication: {crossingIntervals(curve).join(' · ') || 'No sampled preference reversal'}.</p>}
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
    if (analysis.proposed) {
      const strongest = analysis.curves(reference, false)[0];
      return <p>{strongest ? strongest.variable.title + ' produced the largest sampled change in the objective.' : 'No controllable uncertainty variable is mapped.'}</p>;
    }
    const strongest = analysis.curves(reference, true)[0];
    return <p>{strongest ? strongest.variable.title + ' produced the largest sampled change in the decision gap. ' +
      (crossingIntervals(strongest).length ? 'Preference reversal brackets: ' + crossingIntervals(strongest).join(', ') + '.'
        : 'No preference reversal was detected in its sampled range.') : 'No controllable uncertainty variable is mapped.'}</p>;
  } catch (error) { return <p>{error.message}</p>; }
}

function Narrative({ analysis, reference }) {
  const row = analysis.rows[reference];
  return <div aria-live="polite">
    <h3>Objectives</h3><p>Evaluate the proposed decision using {analysis.measures[0].title}.</p>
    <h3>Analysis</h3><p>Under {row.scenario.title}, the objective is {fmt(row.entries[0].values[0])}. Review the range across scenarios before accepting the downside.</p>
    <h3>Human Judgment</h3><p>Revisit the proposal as assumptions change. A staged commitment is a possibility that requires further model analysis.</p>
  </div>;
}
