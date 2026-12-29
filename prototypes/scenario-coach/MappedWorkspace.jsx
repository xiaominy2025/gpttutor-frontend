import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { columnName } from './workbook.js';
import { addressOf, AnalysisEvaluationError, createAnalysis, keyOf } from './mapped-analysis.js';
import { checkWorkbook, editedSheets, prepareEdit } from './workbook-state.js';
import { analyticalWorksheets } from './excel-analysis-report.js';
import { downloadWorkbook } from './workbook-export.js';
import IconAction from './IconAction.jsx';
import { ExportActions, WorkspaceViews } from './WorkspaceToolbar.jsx';
import { PanelHeading, WhatIfInputs, WhatIfResults } from './WhatIfWorkspace.jsx';
import SensitivityPanel from './SensitivityPanel.jsx';
import { DecisionAlternatives, DeRiskingResults } from './DeRisking.jsx';
import { decisionValue, resetDecision, suggestedDecision } from './de-risking.js';
import { scenarioRange, staticSensitivity } from './current-sensitivity.js';
import Configuration from './Configuration.jsx';
import { carryReview, selectSinglePrimary } from './configuration-review.js';
import { matchMappingCells } from './mapping-selection.js';
import { planRelatedMappings } from './variable-pairing.js';
import { replaceInputs, trackPrimary, validateUniqueInputs } from './mapping-transaction.js';
import { applyScenarioMappings, planScenarioColumn, planScenarioMappings } from './scenario-pairing.js';
import { inRectangle, useGridDrag } from './grid-selection.js';
import { formatExcelValue } from './excel-display.js';
import { DiscoverInsights, ManagementPerspective } from './DecisionAdvisor.jsx';
import { advisorRequestBody } from './advisor-display.js';
import { printDecisionReport } from './DecisionReport.jsx';
import { buildInsights } from './insights.js';
import { useModelLayout } from './model-layout.js';
import { appendMappings, missingConfiguration } from './configuration-add.js';
import { formatMappingReferences, parseMappingReferences } from './mapping-references.js';

const worksheetRoles = {
  decision: 'Decision variable',
  uncertainty: 'Scenario variable',
  outcome: 'Decision outcome',
  assumption: 'Scenario assumption',
  alternative: 'Linked decision alternative',
};

const fmt = (value) => typeof value === 'number' ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(value)
  : value === null ? '#DIV/0!' : value ?? '';

function useValidation(sheets, project) {
  const { edits, confirmed, mapping } = project ?? {};
  return useMemo(() => {
    if (!edits) return null;
    try {
      const workbook = checkWorkbook(sheets, edits);
      let analysis, mappingError, analysisError;
      try { analysis = confirmed ? createAnalysis(workbook.engine, workbook.sheets, mapping) : null; }
      catch (error) {
        if (error instanceof AnalysisEvaluationError) analysisError = error.message;
        else mappingError = error.message;
      }
      return { ...workbook, analysis, mappingError, analysisError };
    } catch (error) { return { sheets: editedSheets(sheets, edits), workbookError: error.message }; }
  }, [sheets, edits, confirmed, mapping]);
}

export default function MappedWorkspace({ sheets, project, update, file, bytes, onCorrectionPending, upload, restoredSession, sessionRef, onSessionChange }) {
  const layout = useModelLayout(file);
  const [groups, setGroups] = useState(() => project.confirmed ? { results: true } : { model: true });
  const showModel = () => setGroups((prior) => ({ ...prior, model: true }));
  const [sheetName, setSheetName] = useState(() => {
    const mappedSheet = project.mapping.variables.find(({ input }) => input)?.input.sheet;
    return sheets.some(({ name }) => name === mappedSheet) ? mappedSheet : sheets[0].name;
  });
  const [selection, setSelection] = useState([]);
  const [scattered, setScattered] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const [activePanel, setActivePanel] = useState(null);
  const editing = activePanel === 'configuration';
  const correcting = activePanel === 'model';
  const [targets, setTargets] = useState([]);
  const [adding, setAdding] = useState(null);
  const [mappingDraft, setMappingDraft] = useState('');
  const [preview, setPreview] = useState(null);
  const [history, setHistory] = useState([]);
  const review = project.review ?? [];
  const [corrections, setCorrections] = useState([]);
  const [pendingEdits, setPendingEdits] = useState(null);
  const [worksheetZoom, setWorksheetZoom] = useState(100);
  const inlineCandidate = useRef(null);
  const [columnWidths, setColumnWidths] = useState({});
  const columnDrag = useRef(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const hasPending = Boolean(pendingEdits || edit !== null);
  useEffect(() => {
    onCorrectionPending(hasPending);
    if (!hasPending) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); onCorrectionPending(false); };
  }, [hasPending, onCorrectionPending]);
  const reference = project.reference ?? 0;
  const [trial, setTrial] = useState(() => restoredSession?.trial ?? {});
  const [decisionEdits, setDecisionEdits] = useState(() => restoredSession?.decisionEdits ?? {});
  const [decisionReset, setDecisionReset] = useState(0);

  const [curveKey, setCurveKey] = useState(() => restoredSession?.curveKey ?? '');
  const confirmedValidation = useValidation(sheets, project);
  const draftValidation = useValidation(sheets, pendingEdits ? { ...project, edits: pendingEdits, confirmed: false } : null);
  const validation = draftValidation ?? confirmedValidation;
  const { current } = validation;
  const configured = confirmedValidation.analysis;
  const analysis = hasPending ? null : configured;
  const canDecide = Boolean(configured?.inputs.length);
  const available = { model: true, results: Boolean(analysis), decision: canDecide && !hasPending, advisor: Boolean(analysis) };
  const modelLocked = Boolean(groups.model && (adding || targets.length || preview || hasPending));
  const inputsOpen = available.results && Boolean(groups.results);
  const sensitivityOpen = available.results && Boolean(groups.sensitivity ?? groups.results);
  const decisionsOpen = available.decision && Boolean(groups.decision);
  const advisorOpen = available.advisor && Boolean(groups.advisor);
  function toggleGroup(key) {
    if (!available[key] || (key === 'model' && modelLocked)) return;
    setGroups((prior) => {
      if (key === 'results') {
        const open = !prior.results && !(prior.sensitivity ?? prior.results);
        return { ...prior, results: open, sensitivity: open };
      }
      return { ...prior, [key]: !prior[key] };
    });
  }
  function toggleResultsPanel(key) {
    setGroups((prior) => ({
      ...prior, sensitivity: Boolean(prior.sensitivity ?? prior.results),
      [key]: !Boolean(key === 'sensitivity' ? prior.sensitivity ?? prior.results : prior.results),
    }));
  }
  const staticResult = useMemo(() => analysis ? staticSensitivity(analysis) : null, [analysis]);
  const sensitivityVariable = staticResult?.variables.find(({ key }) => key === curveKey) ?? staticResult?.curves?.[0]?.variable;
  const critical = staticResult?.curves?.[0];
  const canDerisk = Boolean(analysis?.inputs.length && critical && critical.spread > Math.max(1e-8, Math.abs(critical.max) * 1e-12));
  const decisionResultsOpen = canDerisk && decisionsOpen;
  const originals = configured?.alternatives[0].values;
  const defaults = useMemo(() => Object.fromEntries((configured?.inputs ?? []).map(({ key, title, input, explorationBounds }) =>
    [key, suggestedDecision(originals[key], title,
      confirmedValidation.sheets.find(({ name }) => name === input.sheet)?.cells[input.cell]?.format, explorationBounds)])),
  [configured, originals, confirmedValidation.sheets]);
  const decisions = useMemo(() => ({ ...defaults, ...decisionEdits }), [defaults, decisionEdits]);
  const [advisorResult, setAdvisorResult] = useState(() => restoredSession?.advisorResult ?? null);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useLayoutEffect(() => {
    if (!sessionRef) return;
    const within = (values, entries) => {
      const keys = new Set(entries.map(({ input }) => keyOf(input)));
      return Object.fromEntries(Object.entries(values).filter(([key]) => keys.has(key)));
    };
    sessionRef.current = {
      trial: within(trial, project.mapping.variables),
      decisionEdits: within(decisionEdits, project.mapping.inputs),
      curveKey: project.mapping.variables.some(({ input }) => keyOf(input) === curveKey) ? curveKey : '',
      advisorResult,
    };
  }, [sessionRef, project.mapping, trial, decisionEdits, curveKey, advisorResult]);
  const insights = useMemo(() => analysis ? buildInsights(analysis, staticResult, decisions,
    ({ sheet, cell }) => confirmedValidation.sheets.find(({ name }) => name === sheet)?.cells[cell]) : null,
  [analysis, staticResult, decisions, confirmedValidation.sheets]);
  const baseline = useMemo(() => configured ? { ...configured.confirmedInputs, ...trial } : null, [configured, trial]);
  const outcome = useMemo(() => {
    if (!analysis) return {};
    try { return { live: analysis.evaluate(baseline, analysis.alternatives[0]) }; }
    catch (error) { return { viewError: error.message }; }
  }, [analysis, baseline]);
  const { live, viewError } = outcome;
  const selected = selection.at(-1);
  const sheet = validation.sheets.find((item) => item.name === sheetName);
  const selectionKeys = new Set(selection.map(keyOf));
  const sheetDrag = useGridDrag('[data-sheet-row]', (first, last, extend) => {
    choose(Number(last.dataset.sheetRow), Number(last.dataset.sheetCol), { shiftKey: true, ctrlKey: extend },
      { sheet: sheetName, row: Number(first.dataset.sheetRow), col: Number(first.dataset.sheetCol) });
  });
  const setMapping = (mapping, confirmed = false, nextReview = []) => {
    setError('');
    update({ ...project, mapping, confirmed, reference: confirmed ? project.reference : 0, review: nextReview });
  };
  function choose(row, col, event, start = anchor) {
    if (correcting && edit !== null && !targets.length) { setError('Apply the cell edit or press Escape to clear it.'); return; }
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
    const extend = event.ctrlKey || event.metaKey;
    if (extend) {
      const cells = new Map(selection.map(item => [keyOf(item), item]));
      const remove = next.every(item => cells.has(keyOf(item)));
      next.forEach(item => remove ? cells.delete(keyOf(item)) : cells.set(keyOf(item), item));
      if (cells.size > 500) { setError('Select up to 500 cells.'); return; }
      next = [...cells.values()];
    }
    setScattered(Boolean(extend));
    setSelection(next);
    if (!event.shiftKey) setAnchor({ sheet: sheetName, row, col });
    if (adding) { setMappingDraft(formatMappingReferences(next, sheetName)); setError(''); }
    else selectSource(next, event.shiftKey && !extend, extend);
  }
  const resolve = (ref) => !ref ? undefined : current ? current.get(ref)
    : validation.sheets.find(({ name }) => name === ref.sheet)?.cells[ref.cell]?.value;
  const inspect = (ref) => ref && validation.sheets.find(({ name }) => name === ref.sheet)?.cells[ref.cell];
  const selectedCell = inspect(selected);
  const correctionState = edit ? 'draft' : selected && selection.length === 1
    ? (pendingEdits?.some(item => keyOf(item) === keyOf(selected)) ? 'applied'
      : project.edits.some(item => keyOf(item) === keyOf(selected)) ? 'confirmed' : 'selected') : undefined;
  function clearSelection() {
    setAdding(null); setTargets([]); setSelection([]); setAnchor(null); setPreview(null); setError('');
  }
  function beginAdd(category) {
    if (hasPending || preview) return;
    clearSelection();
    setAdding(category);
    setMappingDraft('');
    showModel();
  }
  function confirmAdd() {
    if (!adding || hasPending) return;
    try {
      const refs = parseMappingReferences(mappingDraft, sheetName, validation.sheets);
      changeMapping(appendMappings(project.mapping, adding, refs, resolve, inspect));
    } catch (failure) { setError(failure.message); }
  }
  function chooseSheet(name) {
    if (edit) { setError('Apply the cell edit or press Escape to clear it.'); return; }
    setSheetName(name);
    setAnchor(null);
    if (adding && selection.length) setMappingDraft(formatMappingReferences(selection, name));
    else if (!adding && targets.length < 2) setSelection([]);
  }
  function changePrompt({ sheet, draft }) {
    if (sheet !== undefined) { chooseSheet(sheet); return; }
    setMappingDraft(draft);
    setError('');
    setScattered(true);
    setAnchor(null);
    try { setSelection(parseMappingReferences(draft, sheetName, validation.sheets)); }
    catch { setSelection([]); }
  }
  function chooseTarget(target, event, registry, start = targets[0]) {
    if (adding || hasPending) return;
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
    } else if ((event?.ctrlKey || event?.metaKey) && sameTable && !target.heading &&
        targets.every(item => !item.heading && item.scenarioHeader == null) && target.scenarioHeader == null) {
      setTargets(targets.some(item => item.id === target.id)
        ? targets.filter(item => item.id !== target.id) : [...targets, target]);
    } else setTargets([target]);
    showModel(); setSelection([]); setAnchor(null); setPreview(null); setError('');
  }
  function chooseColumn(cells, heading) {
    if (adding || hasPending) return;
    if (preview) { setError('Review or cancel the current mapping first.'); return; }
    if (!cells.length) { chooseTarget(heading); return; }
    clearSelection();
    setTargets(cells.map((item, i) => ({ ...item, row: i + 1, heading })));
    showModel();
  }
  function changeMapping(mapping, nextReview = carryReview(review, project.mapping, mapping), remapped = false) {
    setHistory((prior) => [...prior.slice(-29), { ...project, review, trial, decisionEdits, curveKey }]);
    const next = remapped ? trackPrimary(project.mapping, mapping, project.confirmed)
      : { ...mapping, primaryChosen: mapping.primaryChosen ?? project.confirmed };
    const normalized = selectSinglePrimary(next, (ref) => Number.isFinite(resolve(ref)));
    setMapping(normalized, false, carryReview(nextReview, next, normalized));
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
    const measures = [result.objective, ...result.secondary];
    for (const { target, ref } of assignments) {
      if (target.table === 'outputs' && target.col === 1 && ref && measures.some((item, index) =>
        index !== target.row && !item.removed && item.cells.some(cell => keyOf(cell) === keyOf(ref)))) {
        throw Error(addressOf(ref) + ' is already mapped as a decision outcome.');
      }
    }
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
  function selectSource(refs, extended, ordered) {
    if (!targets.length || preview) return;
    if (targets.length === 1 && refs.length === 1 && !targets[0].heading) {
      try { propose([{ target: targets[0], ref: refs[0] }]); }
      catch (failure) { setError(failure.message); }
      return;
    }
    if (refs.length !== targets.length && !extended) return;
    try {
      const assignments = matchMappingCells(targets, refs, { ordered });
      propose(assignments, true);
      setError('');
    } catch (failure) { setError(failure.message); }
  }
  function undo() {
    const snapshot = history.at(-1);
    if (!snapshot) return;
    update({ ...project, mapping: snapshot.mapping, confirmed: snapshot.confirmed, reference: snapshot.reference, review: snapshot.review });
    setTrial(snapshot.trial);
    setDecisionEdits(snapshot.decisionEdits);
    setCurveKey(snapshot.curveKey);
    setHistory((prior) => prior.slice(0, -1));
    clearSelection();
  }
  function cancelCellEdit() {
    setEdit(null);
    setError('');
  }
  function startCellEdit(ref) {
    if (!correcting || adding || targets.length || preview || edit || selection.length !== 1 ||
        !selectionKeys.has(keyOf(ref))) return;
    const source = inspect(ref);
    const value = source?.formula === undefined ? String(source?.value ?? '') : '=' + source.formula.replace(/^=/, '');
    setEdit({ ref, value, initial: value, inline: true });
    setError('');
  }
  function finishCorrection() {
    setPendingEdits(null); setCorrections([]); setEdit(null);
    setActivePanel(null); setError('');
  }
  function correctionEdits() {
    const edits = pendingEdits ?? project.edits;
    return edit === null || (edit.inline && edit.value === edit.initial) ? edits : [...edits.filter((item) => keyOf(item) !== keyOf(edit.ref)), prepareEdit(edit.ref, edit.value)];
  }
  useEffect(() => {
    const escape = (event) => {
      if (event.key !== 'Escape' || (!adding && !targets.length && !selection.length && !preview && !edit)) return;
      event.preventDefault();
      if (edit !== null) { cancelCellEdit(); return; }
      setAdding(null); setTargets([]); setSelection([]); setAnchor(null); setPreview(null); setError('');
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [adding, targets.length, selection.length, edit, preview]);
  function applyEdit(event) {
    event.preventDefault();
    if (!correcting || edit === null) return;
    if (edit.inline && edit.value === edit.initial) { setEdit(null); setError(''); return true; }
    try {
      const edits = correctionEdits();
      checkWorkbook(sheets, edits);
      setCorrections((prior) => [...prior.slice(-29), pendingEdits]);
      setPendingEdits(edits);
      setEdit(null);
      setError('');
      return true;
    } catch (failure) { setError(failure.message); return false; }
  }
  function undoCorrection() {
    if (!corrections.length) return;
    setPendingEdits(corrections.at(-1));
    setCorrections((prior) => prior.slice(0, -1));
    setEdit(null); setError('');
  }
  function confirmCorrections() {
    if (edit !== null || !pendingEdits) return;
    try {
      const edits = pendingEdits;
      const checked = checkWorkbook(sheets, edits);
      let mappingError;
      if (project.confirmed) {
        try { createAnalysis(checked.engine, checked.sheets, project.mapping); }
        catch (failure) { if (!(failure instanceof AnalysisEvaluationError)) mappingError = failure.message; }
      }
      update({ ...project, edits, confirmed: project.confirmed && !mappingError });
      setTrial({}); setDecisionEdits({}); setCurveKey('');
      finishCorrection();
      if (mappingError) {
        showModel();
        setError('Review configuration: ' + mappingError);
      }
    } catch (failure) { setError(failure.message); }
  }
  function confirm() {
    try {
      if (hasPending || adding) return;
      if (!validation.engine) throw Error(validation.workbookError);
      const mapping = selectSinglePrimary(project.mapping, (ref) => Number.isFinite(resolve(ref)));
      if (!(mapping.primaryChosen ?? project.confirmed) || !Number.isFinite(resolve(mapping.objective.cells[0]))) {
        throw Error('Select a valid primary objective in Analysis Configuration.');
      }
      if (review.length) throw Error('Resolve the highlighted mapping relationships before confirming.');
      validateUniqueInputs(mapping);
      const next = createAnalysis(validation.engine, validation.sheets, mapping);
      const variables = next.variables.filter(({ indicator }) => !indicator);
      setTrial((prior) => Object.fromEntries(variables.flatMap(({ key }) => {
        const [low, high] = scenarioRange(next.scenarios, key);
        const base = next.confirmedInputs[key];
        const value = prior[key];
        return value >= Math.min(low, base) && value <= Math.max(high, base) ? [[key, value]] : [];
      })));
      setDecisionEdits((prior) => Object.fromEntries(next.inputs.flatMap(({ key }) => {
        const decision = prior[key];
        if (!decision) return [];
        const original = next.alternatives[0].values[key];
        const value = decision.min === null || decision.max === null ? null : decisionValue(decision, decision.value, original);
        return value === decision.value ? [[key, decision]] : [];
      })));
      setCurveKey((key) => variables.some((variable) => variable.key === key) ? key : '');
      setMapping({ ...mapping, primaryChosen: true }, true);
      setActivePanel(null); clearSelection();
      setGroups({ results: true });
    } catch (failure) { setError(failure.message); }
  }
  async function exportModel() {
    try {
      if (hasPending) return;
      if (!current && project.edits.length) throw Error(validation.workbookError);
      const reports = analyticalWorksheets({ analysis, baseline, live, staticResult, variable: sensitivityVariable,
        decisions, critical: canDerisk ? critical : null });
      await downloadWorkbook(bytes, project.edits, validation, reports, file.name);
      setError('');
    } catch (failure) { setError(failure.message); }
  }
  async function exportReport() {
    if (!analysis || !live) return;
    const businessContext = project.businessContext ?? '';
    const advice = advisorResult?.key === advisorRequestBody(insights, businessContext) ? advisorResult.narrative : '';
    try {
      await printDecisionReport({ analysis, live, file, inspect, baseline, staticResult, critical: canDerisk ? critical : null,
        variable: sensitivityVariable, decisions, insights, advice, businessContext, managementActions: project.managementActions ?? '' });
      setError('');
    } catch { setError('The Decision Report could not be opened for printing.'); }
  }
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
    : (scattered ? [] : [selection[0], selected]).map((ref) => {
      if (!ref || ref.sheet !== sheetName) return null;
      const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(ref.cell);
      return { table: sheetName, row: Number(row), col: [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) };
    });
  const roles = useMemo(() => {
    const cells = new Map();
    const add = (ref, role) => {
      if (!ref?.sheet || !ref.cell) return;
      const key = keyOf(ref);
      cells.set(key, [...new Set([...(cells.get(key) ?? []), role])]);
    };
    const m = project.mapping;
    for (const item of m.inputs) add(item.input, 'decision');
    for (const item of m.variables) add(item.input, 'uncertainty');
    for (const item of [m.objective, ...m.secondary]) {
      if (!item.removed) item.cells.forEach(ref => add(ref, 'outcome'));
    }
    for (const item of m.scenarios) Object.values(item.sources).forEach(ref => add(ref, 'assumption'));
    for (const item of m.alternatives ?? []) Object.values(item.sources).forEach(ref => add(ref, 'alternative'));
    return cells;
  }, [project.mapping]);
  const incomplete = !project.confirmed ? missingConfiguration(project.mapping, inspect) : '';
  function setDecisionChoice(key, text) {
    const value = Number(text);
    const decision = decisions[key];
    const original = originals?.[key];
    if (!text.trim() || !Number.isFinite(value) || !decision || decision.min === null || decision.max === null ||
        decisionValue(decision, value, original) !== value) {
      return 'Enter a value within the dial range and use its increment.';
    }
    setDecisionEdits(prior => ({ ...prior, [key]: { ...decision, value } }));
    onSessionChange?.();
    return '';
  }
  const workspace = layout.workspace;
  useLayoutEffect(() => {
    const contents = workspace.current.querySelectorAll('#what-if-content, #decision-input-content, #discover-insights-content');
    const desktop = window.matchMedia('(min-width: 811px)');
    const updateDividers = () => {
      for (const content of contents) {
        const panel = content.parentElement;
        const padding = parseFloat(getComputedStyle(panel).paddingBottom);
        const spare = panel.getBoundingClientRect().bottom - content.getBoundingClientRect().bottom - padding;
        content.toggleAttribute('data-content-end-divider', desktop.matches && !content.hidden && spare >= 32);
      }
    };
    const observer = new ResizeObserver(updateDividers);
    for (const content of contents) {
      observer.observe(content);
      observer.observe(content.parentElement);
    }
    desktop.addEventListener('change', updateDividers);
    updateDividers();
    return () => {
      observer.disconnect();
      desktop.removeEventListener('change', updateDividers);
    };
  }, [workspace]);
  useEffect(() => {
    function exitOutside(event) {
      if (!workspace.current?.contains(event.target)) setActivePanel(null);
    }
    document.addEventListener('click', exitOutside, true);
    return () => document.removeEventListener('click', exitOutside, true);
  }, [workspace]);
  function activatePanel(event) {
    const target = event.target;
    if (target.closest('.panel-toggle, .column-resize, [data-independent-control]')) return;
    setActivePanel(target.closest('[data-workspace-panel]')?.dataset.workspacePanel ?? null);
  }
  return <div className="workbench mapped-workspace" data-active-panel={activePanel}
    ref={workspace} onClick={activatePanel}
    onFocusCapture={(event) => { if (event.target.matches(':focus-visible')) activatePanel(event); }}
    >
    {exportToolbar && createPortal(<ExportActions onModel={!hasPending && (current || !project.edits.length) ? exportModel : undefined}
      onReport={analysis && live ? exportReport : undefined}/>, exportToolbar)}
    {upload}
    <WorkspaceViews visibility={{ model: groups.model, results: inputsOpen || sensitivityOpen, decision: decisionsOpen, advisor: advisorOpen }}
      available={available} modelLocked={modelLocked} onSelect={toggleGroup}/>
    <div className="workspace-group" data-group="model" data-model-open={Boolean(groups.model)} style={layout.style}>
      <div className="workspace-controls">
      <Configuration open={Boolean(groups.model)} collapseDisabled={modelLocked} togglePanel={() => toggleGroup('model')} project={project} resolve={resolve} inspect={inspect} editing={editing}
        adding={adding} beginAdd={beginAdd} confirmAdd={confirmAdd}
        sheets={validation.sheets} promptSheet={sheetName} mappingDraft={mappingDraft} changePrompt={changePrompt}
        promptError={adding ? error : ''}
        decisionChoices={analysis ? decisions : null} setDecisionChoice={setDecisionChoice}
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
        confirm={confirm} canCalculate={Boolean(validation.engine) && !hasPending && !incomplete && !adding}
        error={!adding && !correcting && (error || validation.workbookError || validation.mappingError || viewError)}
        incomplete={incomplete}/>
      </div>
      <div className="workspace-output">
      <section data-workspace-panel="model">
        <PanelHeading title="Data & Model" id="economic-model-content" open={groups.model} disabled={modelLocked} toggle={() => toggleGroup('model')}>
          {groups.model && <div className="worksheet-zoom" role="group" aria-label="Worksheet zoom" data-independent-control>
            <IconAction icon="minus" label="Zoom out worksheet" disabled={worksheetZoom === 60}
              onClick={() => setWorksheetZoom(value => value - 10)}/>
            <output aria-label="Current worksheet zoom">{worksheetZoom}%</output>
            <IconAction icon="plus" label="Zoom in worksheet" disabled={worksheetZoom === 150}
              onClick={() => setWorksheetZoom(value => value + 10)}/>
            <IconAction icon="restoreSize" data-restore-layout label="Restore Layout"
              disabled={!layout.changed} onClick={layout.reset}/>
          </div>}
        </PanelHeading>
        <div id="economic-model-content" hidden={!groups.model}>
          <form className="data-model-toolbar" onSubmit={applyEdit}>

          <select aria-label="Worksheet" data-tooltip={sheetName} value={sheetName} onChange={(event) => chooseSheet(event.target.value)}>
            {validation.sheets.map(({ name }) => <option key={name}>{name}</option>)}</select>
            <output aria-label="Selected cell">{edit?.ref.cell ?? selected?.cell ?? '—'}</output>
            <input aria-label="Formula / value" data-correction-state={correctionState}
              title={correctionState === 'applied' ? 'Applied draft. Confirm Model Corrections to save it in the project.'
                : correctionState === 'confirmed' ? 'Confirmed model correction' : undefined} readOnly={!correcting || Boolean(adding || targets.length) || (!edit && (!selected || selection.length !== 1))}
              value={edit?.value ?? (selectedCell?.formula !== undefined ? '=' + selectedCell.formula.replace(/^=/, '') : selectedCell?.value ?? '')}
              onChange={(event) => setEdit({ ...edit, ref: edit?.ref ?? selected, value: event.target.value })}/>
            <IconAction data-independent-control icon="reset" label="Undo model correction" disabled={!corrections.length} onClick={undoCorrection}/>
            <div className="cell-edit-actions" data-active={edit !== null}>
              <IconAction icon="check" label="Apply to pending corrections (Enter)" data-edit-primary type="submit" disabled={!edit}/>
              <IconAction icon="close" label="Cancel current cell edit (Escape)" data-edit-discard disabled={!edit} onClick={(event) => {
                event.currentTarget.form.querySelector('[aria-label="Formula / value"]').focus();
                cancelCellEdit();
              }}/>
            </div>
          </form>
          <ul className="worksheet-role-legend" aria-label="Worksheet role legend">
            {Object.entries(worksheetRoles).map(([role, label]) => <li key={role} data-role={role}>{label}</li>)}
          </ul>
          <div className="sheet-scroll" role="region" aria-label="Worksheet cells" tabIndex={0}
            data-dragging={Boolean(sheetDrag.extension)} {...sheetDrag.handlers}>
            <table className="sheet-grid" style={{ width: widths.reduce((sum, width) => sum + width, 46), minWidth: 0, zoom: worksheetZoom / 100 }}>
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
                      setColumnWidth(i, columnDrag.current.width + (event.clientX - columnDrag.current.x) / (worksheetZoom / 100));
                  }} onLostPointerCapture={() => { columnDrag.current = null; }} onKeyDown={(event) => {
                    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                    event.preventDefault(); setColumnWidth(i, width + (event.key === 'ArrowLeft' ? -8 : 8));
                  }}/></th>)}</tr></thead>
              <tbody>{Array.from({ length: rowCount }, (_, row) => <tr key={row}><th scope="row">{row + 1}</th>
                {Array.from({ length: colCount }, (_, col) => {
                  const cell = columnName(col + 1) + (row + 1), ref = { sheet: sheetName, cell };
                  const resolvedValue = resolve(ref);
                  const value = fmt(resolvedValue);
                  const cellRoles = roles.get(keyOf(ref));
                  const inline = edit?.inline && keyOf(edit.ref) === keyOf(ref);
                  const range = inRectangle(selectedPoints[0], selectedPoints[1], sheetName, row + 1, col + 1);
                  return <td key={col} aria-label={[cell, value, ...(cellRoles ?? []).map(role => worksheetRoles[role])].filter(Boolean).join(', ')}
                    title={cellRoles?.map(role => worksheetRoles[role]).join(', ')} data-role={cellRoles?.[0]} data-cell={cell}
                    data-edit-active={edit && keyOf(edit.ref) === keyOf(ref) ? true : undefined}
                    data-text={typeof resolvedValue === 'string' ? '' : undefined}
                    data-sheet-row={row + 1} data-sheet-col={col + 1} data-range={range ?? undefined}
                    tabIndex={selected?.sheet === sheetName ? selected.cell === cell ? 0 : -1 : cell === 'A1' ? 0 : -1}
                    aria-selected={selectionKeys.has(keyOf(ref))} onClick={(event) => {
                      if (event.detail === 1) inlineCandidate.current = !adding && !event.ctrlKey && !event.metaKey && !targets.length && !preview ? keyOf(ref) : null;
                      choose(row + 1, col + 1, event);
                    }}
                    onDoubleClick={(event) => {
                      if (event.shiftKey || event.ctrlKey || event.metaKey || inlineCandidate.current !== keyOf(ref)) return;
                      startCellEdit(ref);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'F2') { event.preventDefault(); startCellEdit(ref); return; }
                      if (['Enter', ' '].includes(event.key)) { event.preventDefault(); choose(row + 1, col + 1, event); return; }
                      const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
                      if (!step) return;
                      const r = row + 1 + step[0], c = col + 1 + step[1];
                      if (r < 1 || r > rowCount || c < 1 || c > colCount) return;
                      event.preventDefault();
                      choose(r, c, event);
                      event.currentTarget.closest('table').querySelector('[data-cell="' + columnName(c) + r + '"]')?.focus();
                    }}>{inline ? <input className="worksheet-inline-edit" aria-label={'Edit ' + cell} autoFocus value={edit.value}
                      onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}
                      onDoubleClick={event => event.stopPropagation()}
                      onChange={event => setEdit({ ...edit, value: event.target.value })}
                      onKeyDown={event => {
                        event.stopPropagation();
                        if (event.key === 'Enter') { if (!applyEdit(event)) return; }
                        else if (event.key === 'Escape') { event.preventDefault(); cancelCellEdit(); }
                        else return;
                        event.currentTarget.closest('td').focus();
                      }}/> : resolvedValue === null ? value : formatExcelValue(resolvedValue, sheet.cells[cell]?.format)}</td>;
                })}</tr>)}</tbody>
            </table>
          </div>
          {(correcting || hasPending) && <div className="configuration-confirm model-confirm" data-independent-control>
            {error && <p role="alert" className="configuration-error">{error}</p>}
            {hasPending && <p role="status" className="note">
              {edit ? 'Cell edit pending. Press Enter to apply it or Escape to cancel.' : pendingEdits.length + (pendingEdits.length === 1 ? ' correction staged.' : ' corrections staged.')}
              {' Confirm or discard corrections to resume analysis and project file actions.'}
            </p>}
            {pendingEdits && <button type="button" data-edit-discard disabled={edit !== null} onClick={finishCorrection}>Discard corrections</button>}
            <IconAction icon="check" label="Confirm Model Corrections" data-edit-primary={edit === null && pendingEdits ? true : undefined} disabled={!pendingEdits || edit !== null} onClick={confirmCorrections}/>
          </div>}
        </div>
        {!hasPending && confirmedValidation.analysisError && <p role="alert">Analysis unavailable. Review the model for {confirmedValidation.analysisError}</p>}
      </section>
      {groups.model && <button type="button" className="model-resize-corner" data-independent-control
        aria-label="Resize workspace width and height" title="Resize workspace width and height"
        onKeyDown={layout.cornerKeys} {...layout.pointer('corner')}/>}
      </div>
      {groups.model && <div className="model-layout-divider" data-independent-control role="separator"
        aria-label="Resize model panels" title="Adjust panel widths" aria-orientation="vertical"
        aria-valuenow={layout.dividerPercent} tabIndex={0} onDoubleClick={layout.resetDivider}
        onKeyDown={layout.dividerKeys} {...layout.pointer('divider')}/>}
    </div>
    <div className="workspace-group" data-group="results">
      <div className="workspace-controls">
      <section className="what-if-panel">
        <PanelHeading title="What-If Analysis" id="what-if-content" disabled={!available.results} open={inputsOpen} toggle={() => toggleResultsPanel('results')}/>
        <div id="what-if-content" hidden={!inputsOpen}>
          {configured && <WhatIfInputs analysis={configured} trial={trial} baseline={baseline} inspect={inspect} selected={sensitivityVariable?.key}
            change={(key, value) => { setTrial((prior) => ({ ...prior, [key]: value })); setCurveKey(key); onSessionChange?.(); }}
            reset={() => { setTrial({}); onSessionChange?.(); }}/>}
        </div>
      </section>
      </div>
      <div className="workspace-output">
      <section className="what-if-panel">
        <PanelHeading title="Scenario Results" id="scenario-results-content" open={inputsOpen} disabled={!available.results} toggle={() => toggleResultsPanel('results')}/>
        <div id="scenario-results-content" hidden={!inputsOpen}>
          {viewError && !live && <p role="alert">{viewError}</p>}
          {analysis && <WhatIfResults analysis={analysis} live={live} inspect={inspect}/>}
        </div>
      </section>
      <section className="sensitivity-panel">
        <PanelHeading title="Sensitivity Analysis" id="sensitivity-content" open={sensitivityOpen} disabled={!available.results}
          toggle={() => toggleResultsPanel('sensitivity')}/>
        <div id="sensitivity-content" hidden={!sensitivityOpen}>
          {analysis && <SensitivityPanel analysis={analysis} baseline={baseline} live={live} variable={sensitivityVariable} staticResult={staticResult}
            choose={(key) => { setCurveKey(key); onSessionChange?.(); }} inspect={inspect} open={sensitivityOpen}/>}
        </div>
      </section>
      </div>
    </div>
    <div className="workspace-group" data-group="decision">
      <div className="workspace-controls">
      <section className="decision-panel">
        <PanelHeading title="De-risking Analysis" id="decision-input-content" disabled={!available.decision} open={decisionsOpen}
          toggle={() => toggleGroup('decision')}>
          {decisionsOpen && <IconAction icon="reset" label="Reset alternative decision" onClick={() => {
            setDecisionEdits(Object.fromEntries(Object.entries(decisions).map(([key, decision]) =>
              [key, resetDecision(decision, originals[key])])));
            setDecisionReset((prior) => prior + 1);
            onSessionChange?.();
          }}/>}
        </PanelHeading>
        <div id="decision-input-content" hidden={!decisionsOpen}>
          {canDecide && <DecisionAlternatives analysis={configured} decisions={decisions} inspect={inspect}
            resetToken={decisionReset} change={(key, value) => { setDecisionEdits((prior) => ({ ...prior, [key]: value })); onSessionChange?.(); }}/>}
        </div>
      </section>
      </div>
      <div className="workspace-output">
      <section className="decision-panel">
        <PanelHeading title="De-risking Analysis" id="decision-results-content" open={decisionResultsOpen} disabled={!canDerisk}
          toggle={() => toggleGroup('decision')}/>
        <div id="decision-results-content" hidden={!decisionResultsOpen}>
          {canDerisk && <DeRiskingResults analysis={analysis} critical={critical} decisions={decisions} inspect={inspect} open={decisionResultsOpen}/>}
        </div>
      </section>
      </div>
    </div>
    <div className="workspace-group" data-group="advisor">
      <div className="workspace-controls">
      <section>
        <PanelHeading title="Discover Insights" id="discover-insights-content" open={advisorOpen} disabled={!available.advisor}
          toggle={() => toggleGroup('advisor')}/>
        <div id="discover-insights-content" hidden={!advisorOpen}>{insights && <DiscoverInsights insights={insights}/>}</div>
      </section>
      </div>
      <div className="workspace-output">
      <section>
        <PanelHeading title="AI Management Advisor" id="management-perspective-content" open={advisorOpen} disabled={!available.advisor}
          toggle={() => toggleGroup('advisor')}/>
        <div id="management-perspective-content" hidden={!advisorOpen}><ManagementPerspective insights={insights} result={advisorResult} setResult={(next) => {
          if (!mounted.current) return;
          setAdvisorResult(next);
          if (next || advisorResult) onSessionChange?.();
        }}
          businessContext={project.businessContext ?? ''}
          onBusinessContext={(businessContext) => update({ ...project, businessContext })}
          managementActions={project.managementActions ?? ''}
          onManagementActions={(managementActions) => update({ ...project, managementActions })}/></div>
      </section>
      </div>
    </div>

  </div>;
}
