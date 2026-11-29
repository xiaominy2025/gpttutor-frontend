import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { parameterFields, resolvedDistribution } from './simulation-review/distributions.js';
import { defaultSimulationRuns, independenceStatement, simulationRuns } from './simulation-review/run-settings.js';
import { validateSimulationWorkload } from './simulation-review/simulation-engine.js';
import { carryReview, selectSinglePrimary } from './configuration-review.js';
import { formatMappingReferences, parseMappingReferences } from './mapping-references.js';
import { matchMappingCells } from './mapping-selection.js';
import { planRelatedMappings } from './variable-pairing.js';
import { replaceInputs, trackPrimary, validateUniqueInputs } from './mapping-transaction.js';
import { applyScenarioMappings, planScenarioColumn, planScenarioMappings } from './scenario-pairing.js';
import { inRectangle, useGridDrag } from './grid-selection.js';
import { useModelLayout } from './simulation-review/model-layout.js';
import { roleHighlights, worksheetRoles } from './simulation-review/worksheet-roles.js';
import { formatExcelValue } from './excel-display.js';
import { DiscoverInsights, ManagementPerspective } from './DecisionAdvisor.jsx';
import { advisorRequestBody } from './advisor-display.js';
import { printDecisionReport } from './DecisionReport.jsx';
import { buildInsights } from './insights.js';

const fmt = (value) => typeof value === 'number' ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(value)
  : value === null ? '#DIV/0!' : value ?? '';

function useValidation(sheets, project, configurationOnly) {
  const { edits, confirmed, mapping } = project ?? {};
  return useMemo(() => {
    if (!edits) return null;
    try {
      const workbook = checkWorkbook(sheets, edits);
      let analysis, mappingError, analysisError;
      try { analysis = confirmed && !configurationOnly ? createAnalysis(workbook.engine, workbook.sheets, mapping) : null; }
      catch (error) {
        if (error instanceof AnalysisEvaluationError) analysisError = error.message;
        else mappingError = error.message;
      }
      return { ...workbook, analysis, mappingError, analysisError };
    } catch (error) { return { sheets: editedSheets(sheets, edits), workbookError: error.message }; }
  }, [sheets, edits, confirmed, mapping, configurationOnly]);
}

export default function MappedWorkspace({ sheets, project, update, file, bytes, onCorrectionPending, upload, distributionPanel, renderSimulationGroups, simulationViews, onSimulationRun }) {
  const configurationOnly = Boolean(distributionPanel);
  const [parameterEditor, setParameterEditor] = useState(null);
  const [addingVariables, setAddingVariables] = useState(false);
  const [mappingDraft, setMappingDraft] = useState('');
  const distributions = project.distributions ?? {};
  function openParameters(input, label, kind) {
    if (!input || !Number.isFinite(resolve(input)) || inspect(input)?.formula !== undefined) {
      setError('Map an editable numeric uncertainty input first.');
      return;
    }
    const key = keyOf(input);
    const current = parameterEditor?.key === key ? parameterEditor : distributions[key];
    const compatible = current && parameterFields[current.kind] === parameterFields[kind];
    clearSelection();
    const history = parameterEditor?.key === key ? parameterEditor.history : [];
    const priorType = current && current.kind !== kind
      ? [{kind:current.kind, parameters:current.parameters, sources:current.sources ?? {}}] : [];
    setParameterEditor({ key, label, kind, units:inspect(input)?.format?.includes('%') ? 'percent' : 'number',
      parameters: compatible ? {...current.parameters} : {}, sources: compatible ? {...current.sources} : {},
      history:[...history, ...priorType] });
    return !compatible;
  }
  function changeParameters(parameters, sources) {
    setParameterEditor(prior => ({ ...prior, parameters, sources,
      history:[...prior.history, { parameters:prior.parameters, sources:prior.sources }] }));
    clearSelection();
  }
  function closeParameters() {
    setParameterEditor(null);
    clearSelection();
  }
  function applyParameters() {
    try {
      const { key, kind, parameters, sources, units } = parameterEditor;
      const next = resolvedDistribution({ kind, parameters, sources }, resolve);
      setHistory(prior => [...prior.slice(-29), {...project, review}]);
      update({ ...project, confirmed:false, distributions:{...distributions, [key]:{...next, sources, units}} });
      closeParameters();
    } catch (failure) { setError(failure.message); }
  }
  function undoParameters() {
    setParameterEditor(prior => ({ ...prior, ...prior.history.at(-1), history:prior.history.slice(0,-1) }));
    clearSelection();
  }
  const [simulationSlots, setSimulationSlots] = useState({});
  const simulationTargets = useMemo(() => Object.fromEntries([
    'simulationControls', 'simulationOutcome', 'simulationAlternatives', 'simulationDecisionReset',
    'simulationDecision', 'simulationSensitivity', 'simulationInsights', 'simulationAdvisor',
  ].map(id => [id, node => setSimulationSlots(prior => ({ ...prior, [id]: node }))])), []);
  const [groups, setGroups] = useState(() => project.confirmed ? (configurationOnly ? { results:true, decision:true, advisor:true } : { results: true }) : { model: true });
  const showModel = () => setGroups((prior) => ({ ...prior, model: true }));
  const [sheetName, setSheetName] = useState(() => {
    const mappedSheet = project.mapping.variables.find(({ input }) => input)?.input.sheet;
    return sheets.some(({ name }) => name === mappedSheet) ? mappedSheet : sheets[0].name;
  });
  const [selection, setSelection] = useState([]);
  const [disjoint, setDisjoint] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const [activePanel, setActivePanel] = useState(null);
  const editing = activePanel === 'configuration';
  const correcting = activePanel === 'model';
  const [targets, setTargets] = useState([]);
  const [preview, setPreview] = useState(null);
  const [history, setHistory] = useState([]);
  const review = project.review ?? [];
  const [corrections, setCorrections] = useState([]);
  const [pendingEdits, setPendingEdits] = useState(null);
  const [split, setSplit] = useState(configurationOnly ? 45 : 50);
  const inlineCandidate = useRef(null);
  const [columnWidths, setColumnWidths] = useState({});
  const [worksheetZoom, setWorksheetZoom] = useState(100);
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
  const [trial, setTrial] = useState({});
  const [decisionEdits, setDecisionEdits] = useState({});
  const [decisionReset, setDecisionReset] = useState(0);

  const [curveKey, setCurveKey] = useState('');
  const confirmedValidation = useValidation(sheets, project, configurationOnly);
  const draftValidation = useValidation(sheets, pendingEdits ? { ...project, edits: pendingEdits, confirmed: false } : null, configurationOnly);
  const validation = draftValidation ?? confirmedValidation;
  const { current } = validation;
  const configured = confirmedValidation.analysis;
  const analysis = hasPending ? null : configured;
  const canDecide = Boolean(configured?.inputs.length);
  const available = configurationOnly ? { model:true, results:project.confirmed, decision:project.confirmed, advisor:true } :
    { model: true, results: Boolean(analysis), decision: canDecide && !hasPending, advisor: Boolean(analysis) };
  const modelLocked = Boolean(groups.model && (addingVariables || parameterEditor || targets.length || preview || hasPending));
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
  const defaults = useMemo(() => Object.fromEntries((configured?.inputs ?? []).map(({ key, title, input }) =>
    [key, suggestedDecision(originals[key], title, confirmedValidation.sheets.find(({ name }) => name === input.sheet)?.cells[input.cell]?.format)])),
  [configured, originals, confirmedValidation.sheets]);
  const decisions = useMemo(() => ({ ...defaults, ...decisionEdits }), [defaults, decisionEdits]);
  const [advisorResult, setAdvisorResult] = useState(null);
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
  const selected = addingVariables ? selection.findLast(ref => ref.sheet === sheetName) : selection.at(-1);
  const sheet = validation.sheets.find((item) => item.name === sheetName);
  const selectionKeys = new Set(selection.map(keyOf));
  const roles = useMemo(() => configurationOnly ? roleHighlights(project.mapping, distributions) : null,
    [configurationOnly, project.mapping, distributions]);
  const sheetDrag = useGridDrag('[data-sheet-row]', (first, last, additive) => {
    choose(Number(last.dataset.sheetRow), Number(last.dataset.sheetCol), { shiftKey: true, ctrlKey: additive },
      { sheet: sheetName, row: Number(first.dataset.sheetRow), col: Number(first.dataset.sheetCol) });
  });
  const setMapping = (mapping, confirmed = false, nextReview = []) => {
    setError('');
    const inputKeys = new Set(mapping.variables.flatMap(({input}) => input ? [keyOf(input)] : []));
    const retained = configurationOnly ? { distributions:Object.fromEntries(Object.entries(distributions).filter(([key]) => inputKeys.has(key))) } : {};
    update({ ...project, ...retained, mapping, confirmed, reference: confirmed ? project.reference : 0, review: nextReview });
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
    const additive = configurationOnly && (event.ctrlKey || event.metaKey);
    if (addingVariables && !additive) next = [...selection.filter(location => location.sheet !== sheetName), ...next];
    if (additive) {
      const previous = new Map(selection.map(location => [keyOf(location), location]));
      const remove = next.every(location => previous.has(keyOf(location)));
      for (const location of next) {
        if (remove) previous.delete(keyOf(location));
        else previous.set(keyOf(location), location);
      }
      next = [...previous.values()];
    }
    if (next.length > 500) { setError('Select up to 500 cells.'); return; }
    setDisjoint(Boolean(addingVariables || additive || (disjoint && targets.length)));
    setSelection(next);
    if (!event.shiftKey) setAnchor({ sheet: sheetName, row, col });
    if (!addingVariables && !additive && !(disjoint && targets.length)) selectSource(next, event.shiftKey);
    if (addingVariables) { setMappingDraft(formatMappingReferences(next, sheetName)); setError(''); }
  }
  const resolve = (ref) => !ref ? undefined : current ? current.get(ref)
    : validation.sheets.find(({ name }) => name === ref.sheet)?.cells[ref.cell]?.value;
  const inspect = (ref) => ref && validation.sheets.find(({ name }) => name === ref.sheet)?.cells[ref.cell];
  const selectedCell = inspect(selected);
  const correctionState = configurationOnly && correcting && (edit || selected && selection.length === 1)
    ? (edit ? 'draft' : pendingEdits?.some(item => keyOf(item) === keyOf(selected)) ? 'applied'
      : project.edits.some(item => keyOf(item) === keyOf(selected)) ? 'confirmed' : 'selected') : undefined;
  const configurationError = (!correcting || (configurationOnly && (targets.length || validation.workbookError))) &&
    (error || validation.workbookError || validation.mappingError || viewError);
  function clearSelection() {
    setTargets([]); setSelection([]); setDisjoint(false); setAnchor(null); setPreview(null); setError('');
  }
  function beginVariableBatch() {
    if (hasPending || preview || parameterEditor) return;
    clearSelection();
    showModel();
    setMappingDraft('');
    setAddingVariables(true);
  }
  function cancelVariableBatch() {
    setAddingVariables(false);
    clearSelection();
  }
  function confirmVariableBatch(event) {
    event.preventDefault();
    try {
      const refs = parseMappingReferences(mappingDraft, sheetName, validation.sheets);
      if (project.mapping.variables.length + refs.length > 12) throw Error('Add up to 12 uncertain variables in total.');
      const existing = new Set([...project.mapping.variables, ...project.mapping.inputs].map(({input}) => keyOf(input)));
      const variables = refs.map(input => {
        const address = addressOf(input);
        if (existing.has(keyOf(input))) throw Error(address + ' is already mapped as an input.');
        const cell = inspect(input);
        if (!cell || cell.formula !== undefined || !Number.isFinite(resolve(input))) {
          throw Error(address + ' must contain an editable numerical worksheet value.');
        }
        const [, letters, row] = /^([A-Z]+)([0-9]+)$/.exec(input.cell);
        const col = [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
        const neighbor = col > 1 ? {sheet:input.sheet, cell:columnName(col - 1) + row} : null;
        const label = neighbor && typeof resolve(neighbor) === 'string' && resolve(neighbor).trim() ? neighbor : null;
        return {input, label};
      });
      changeMapping({...project.mapping, variables:[...project.mapping.variables, ...variables]});
      setAddingVariables(false);
    } catch (failure) { setError(failure.message); }
  }
  function chooseSheet(name) {
    if (edit) { setError('Apply the cell edit or press Escape to clear it.'); return; }
    setSheetName(name);
    setAnchor(null);
    if (!addingVariables) setSelection([]);
    else if (selection.length) setMappingDraft(formatMappingReferences(selection, name));
  }
  function changeVariablePrompt({ sheet, draft }) {
    if (sheet !== undefined) { chooseSheet(sheet); return; }
    setError('');
    setAnchor(null);
    setDisjoint(true);
    setMappingDraft(draft);
    try { setSelection(parseMappingReferences(draft, sheetName, validation.sheets)); }
    catch { setSelection([]); }
  }
  function chooseTarget(target, event, registry, start = targets[0]) {
    if (addingVariables) return;
    if (preview) { setError('Review or cancel the current mapping first.'); return; }
    if (target.type !== 'parameter' && parameterEditor) closeParameters();
    const first = start;
    const sameTable = first?.table && first.table === target.table;
    const additive = configurationOnly && (event?.ctrlKey || event?.metaKey) && sameTable && !target.heading;
    let picks = [target];
    if (event?.shiftKey && sameTable) {
      const rowLow = Math.min(first.row, target.row), rowHigh = Math.max(first.row, target.row);
      const colLow = Math.min(first.col, target.col), colHigh = Math.max(first.col, target.col);
      picks = [];
      for (let r = rowLow; r <= rowHigh; r++) for (let c = colLow; c <= colHigh; c++) {
        const next = registry.get(target.table + ':' + r + ':' + c);
        if (!next) { setError('Select a range containing only mapping cells.'); return; }
        picks.push(next);
      }
    }
    if (additive) {
      if ([...targets, ...picks].some(item => item.type !== target.type || item.heading)) {
        setError('Select matching mapping fields for a disjoint assignment.'); return;
      }
      const prior = new Map(targets.map(item => [item.id, item]));
      const remove = picks.every(item => prior.has(item.id));
      for (const item of picks) {
        if (remove) prior.delete(item.id);
        else prior.set(item.id, item);
      }
      picks = [...prior.values()];
    }
    setTargets(picks);
    setDisjoint(Boolean(additive));
    showModel(); setSelection([]); setAnchor(null); setPreview(null); setError('');
  }
  function chooseColumn(cells, heading) {
    if (preview) { setError('Review or cancel the current mapping first.'); return; }
    if (!cells.length) { chooseTarget(heading); return; }
    clearSelection();
    setTargets(cells.map((item, i) => ({ ...item, row: i + 1, heading })));
    showModel();
  }
  function changeMapping(mapping, nextReview = carryReview(review, project.mapping, mapping), remapped = false) {
    setHistory((prior) => [...prior.slice(-29), { ...project, review }]);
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
    if (preview.blocked) return;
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
    if (assignments.every(({target}) => target.type === 'parameter')) {
      const {kind, units} = parameterEditor;
      const parameters = {...parameterEditor.parameters}, sources = {...parameterEditor.sources};
      for (const {target, ref} of assignments) {
        const source = inspect(ref);
        const value = resolve(ref);
        if (!Number.isFinite(value)) throw Error(target.title + ': choose a numerical worksheet value.');
        if (source?.format && source.format !== 'General' &&
            source.format.includes('%') !== (units === 'percent')) {
          throw Error(target.title + ': worksheet formatting does not match the input units.');
        }
        parameters[target.parameter] = value;
        sources[target.parameter] = ref;
      }
      if (parameterFields[kind].every(([key]) => Number.isFinite(sources[key] ? resolve(sources[key]) : parameters[key]))) {
        resolvedDistribution({kind, parameters, sources}, resolve);
      }
      changeParameters(parameters, sources);
      return;
    }
    if (configurationOnly) {
      const reviewed = assignments.map(assignment => {
        const {target, ref} = assignment;
        const cell = inspect(ref);
        if (!['decision', 'variable'].includes(target.type) || cell?.formula === undefined) return assignment;
        const reason = /_xll\.psi/i.test(cell.formula) ? 'contains an unsupported Solver formula' : 'contains a formula';
        return { ...assignment, issue:ref.cell + ' ' + reason + '. Select an editable numerical input.' };
      });
      if (reviewed.some(({issue}) => issue)) {
        setPreview({ stage:'explicit', batch:true, assignments:reviewed, blocked:validation.workbookError
          ? 'This workbook cannot calculate in the current evaluator. Cancel the review and open a compatible workbook.'
          : 'Cancel this review and select editable worksheet inputs. No assignments have been applied.',
          anchorIds:reviewed.map(({target}) => target.id) });
        setError('');
        return;
      }
    }
    const mapping = patchAssignments(assignments);
    const related = planRelatedMappings(assignments, mapping, validation.sheets, resolve);
    const plan = { ...related, assignments, mapping, stage: 'explicit', batch, anchorIds: assignments.map(({ target }) => target.id) };
    if (batch) setPreview(plan);
    else applyExplicit(plan);
  }
  function applyDisjointSelection() {
    if (targets.length !== selection.length || !targets.length || targets.some(target => target.heading) ||
        new Set(targets.map(target => target.type)).size !== 1) {
      setError('Select the same number of worksheet cells and matching mapping fields.'); return;
    }
    try {
      const ordered = [...targets].sort((a, b) => a.row - b.row || a.col - b.col);
      propose(ordered.map((target, i) => ({ target, ref: selection[i] })), true);
    } catch (failure) { setError(failure.message); }
  }
  function selectSource(refs, extended) {
    if (!targets.length || preview) return;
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
    update({ ...project, ...(configurationOnly ? {distributions:snapshot.distributions ?? {}} : {}),
      mapping: snapshot.mapping, confirmed: snapshot.confirmed && (!configurationOnly || snapshot.edits === project.edits),
      reference: snapshot.reference, review: snapshot.review });
    setTrial({}); setDecisionEdits({});
    setHistory((prior) => prior.slice(0, -1));
    closeParameters();
  }
  function finishCorrection() {
    setPendingEdits(null); setCorrections([]); setEdit(null);
    setActivePanel(null); setError('');
  }
  function correctionEdits() {
    const edits = pendingEdits ?? project.edits;
    return edit === null || edit.inline && edit.value === edit.initial ? edits : [...edits.filter((item) => keyOf(item) !== keyOf(edit.ref)), prepareEdit(edit.ref, edit.value)];
  }
  useEffect(() => {
    const escape = (event) => {
      if (event.key !== 'Escape' || (!addingVariables && !parameterEditor && !targets.length && !selection.length && !preview && !(correcting && edit))) return;
      event.preventDefault();
      if (correcting && edit !== null) { setEdit(null); setError(''); return; }
      if (addingVariables) { cancelVariableBatch(); return; }
      if (parameterEditor) { closeParameters(); return; }
      setTargets([]); setSelection([]); setDisjoint(false); setAnchor(null); setPreview(null); setError('');
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [targets.length, selection.length, correcting, edit, preview, addingVariables, parameterEditor]);
  function applyEdit(event) {
    event.preventDefault();
    if (!correcting || edit === null) return;
    try {
      if (edit.inline && edit.value === edit.initial) { setEdit(null); setError(''); return true; }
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
    try {
      const edits = correctionEdits();
      if (edits === project.edits) { finishCorrection(); return; }
      const checked = checkWorkbook(sheets, edits);
      let mappingError;
      if (project.confirmed && !configurationOnly) {
        try { createAnalysis(checked.engine, checked.sheets, project.mapping); }
        catch (failure) { if (!(failure instanceof AnalysisEvaluationError)) mappingError = failure.message; }
      }
      update({ ...project, edits, confirmed: project.confirmed && !configurationOnly && !mappingError });
      setTrial({}); setDecisionEdits({}); setCurveKey('');
      finishCorrection();
      if (mappingError) {
        showModel();
        setError('Review configuration: ' + mappingError);
      }
    } catch (failure) { setError(failure.message); }
  }
  function validatedConfiguration() {
    if (addingVariables) throw Error('Confirm or cancel the variable selection first.');
    if (hasPending) throw Error('Confirm or discard worksheet corrections first.');
    if (!validation.engine) throw Error(validation.workbookError);
    const mapping = selectSinglePrimary(project.mapping, (ref) => Number.isFinite(resolve(ref)));
    if (!(mapping.primaryChosen ?? project.confirmed) || !Number.isFinite(resolve(mapping.objective.cells[0]))) {
      throw Error(configurationOnly ? 'Select one valid economic output in the Simulate column.' :
        'Select a valid primary objective in Analysis Configuration.');
    }
    if (review.length) throw Error('Resolve the highlighted mapping relationships before confirming.');
    validateUniqueInputs(mapping);
    return mapping;
  }

  function validatedDistributions(mapping) {
    const draws = simulationRuns(project.simulationRuns ?? defaultSimulationRuns);
    validateSimulationWorkload(validation.engine.formulaKeys.length, mapping.variables.length, 1, draws);
    if (mapping.inputs.length > 1) throw Error('Keep at most one decision variable for this prototype.');
    const inputs = [...mapping.variables, ...mapping.inputs];
    if (!mapping.variables.length || inputs.some(({ input }) =>
      !input || !Number.isFinite(resolve(input)) || inspect(input)?.formula !== undefined)) {
      throw Error('Map uncertainty and decision rows to numeric workbook inputs.');
    }
    if (mapping.secondary.some(({ cells }) => !Number.isFinite(resolve(cells[0])))) {
      throw Error('Map each secondary output to a numeric workbook cell.');
    }
    if (parameterEditor) throw Error('Apply or cancel the distribution editor before confirming.');
    return Object.fromEntries(mapping.variables.map(({input}) => {
      const key = keyOf(input);
      const distribution = distributions[key];
      if (!distribution) throw Error('Choose and apply a distribution for ' + addressOf(input) + '.');
      const units = inspect(input)?.format?.includes('%') ? 'percent' : 'number';
      if (distribution.units && distribution.units !== units) throw Error('Review the distribution units for ' + addressOf(input) + '.');
      return [key, {...distribution, ...resolvedDistribution(distribution, resolve), units}];
    }));
  }

  function confirm() {
    try {
      if (hasPending) return;
      const mapping = validatedConfiguration();
      if (configurationOnly) {
        const confirmedDistributions = validatedDistributions(mapping);
        const simulationSeed = project.simulationSeed ?? String(crypto.getRandomValues(new Uint32Array(1))[0]);
        update({...project, mapping:{...mapping, primaryChosen:true}, distributions:confirmedDistributions, confirmed:true,
          simulationSeed, review:[]});
        setActivePanel(null); clearSelection();
        setGroups({ results:true, decision:true, advisor:true });
        onSimulationRun();
        return;
      }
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

  let readyToRun = false;
  let runIssue;
  if (configurationOnly && !preview && !targets.length) {
    try { validatedDistributions(validatedConfiguration()); readyToRun = true; }
    catch (failure) { runIssue = failure.message; }
  }

  const exportToolbar = document.getElementById('scenario-project-exports');
  const selectedPoints = sheetDrag.extension
    ? sheetDrag.extension.map((node) => ({ table: sheetName, row: Number(node.dataset.sheetRow), col: Number(node.dataset.sheetCol) }))
    : (disjoint ? [] : [selection[0], selected]).map((ref) => {
      if (!ref || ref.sheet !== sheetName) return null;
      const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(ref.cell);
      return { table: sheetName, row: Number(row), col: [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) };
    });
  const proportion = split;
  const resize = (value) => setSplit(Math.min(70, Math.max(20, value)));
  const layout = useModelLayout(sheets, configurationOnly);
  const workspace = layout.workspace;
  useEffect(() => {
    function exitOutside(event) {
      if (!workspace.current?.contains(event.target)) setActivePanel(null);
    }
    document.addEventListener('click', exitOutside, true);
    return () => document.removeEventListener('click', exitOutside, true);
  }, []);
  function activatePanel(event) {
    const target = event.target;
    if (target.closest('.panel-toggle, .column-resize, [data-independent-control]')) return;
    setActivePanel(target.closest('[data-workspace-panel]')?.dataset.workspacePanel ?? null);
  }
  return <div className="workbench mapped-workspace" data-active-panel={activePanel}
    ref={workspace} onClick={activatePanel}
    onFocusCapture={(event) => { if (event.target.matches(':focus-visible')) activatePanel(event); }}
    style={{ '--config-share': proportion + 'fr', '--model-share': (100 - proportion) + 'fr', ...layout.style }}>
    {exportToolbar && createPortal(<ExportActions onModel={!hasPending && (current || !project.edits.length) ? exportModel : undefined}
      onReport={analysis && live ? exportReport : undefined}/>, exportToolbar)}
    {upload}
    {!configurationOnly && <div className="workspace-divider" role="separator" aria-label="Resize workspace panels" aria-orientation="vertical"
      aria-valuemin={20} aria-valuemax={70} aria-valuenow={proportion} tabIndex={0}
      onPointerDown={(event) => { if (event.button === 0) { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); } }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const box = event.currentTarget.parentElement.getBoundingClientRect();
        resize((event.clientX - box.left) / box.width * 100);
      }} onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault(); resize(proportion + (event.key === 'ArrowLeft' ? -3 : 3));
      }}/> }
    <WorkspaceViews views={simulationViews}
      visibility={configurationOnly ? groups : { model: groups.model, results: inputsOpen || sensitivityOpen, decision: decisionsOpen, advisor: advisorOpen }}
      available={available} modelLocked={modelLocked} onSelect={toggleGroup}/>
    <div className="workspace-group" data-group="model">
      {configurationOnly && groups.model && <div className="workspace-divider simulation-model-divider" role="separator"
        aria-label="Resize workspace panels" aria-orientation="vertical" aria-valuenow={layout.dividerPercent}
        data-independent-control tabIndex={0} {...layout.pointer('divider')} onKeyDown={layout.dividerKeys}
        onDoubleClick={layout.resetDivider}/>}
      <div className="workspace-controls">
      <Configuration variableBatch={configurationOnly ? {active:addingVariables, begin:beginVariableBatch,
        cancel:cancelVariableBatch, confirm:confirmVariableBatch, change:changeVariablePrompt,
        sheets:validation.sheets, sheet:sheetName, draft:mappingDraft, disabled:hasPending} : undefined}
        configurationOnly={configurationOnly} parameterConfig={configurationOnly ? {
        distributions, editor:parameterEditor, openParameters, closeParameters, applyParameters, undoParameters,
        changeParameters, setError,
      } : undefined} open={Boolean(groups.model)} collapseDisabled={modelLocked} togglePanel={() => toggleGroup('model')} project={project} resolve={resolve} inspect={inspect} editing={editing}
        focus={targets} worksheetSelected={Boolean(selection.length || sheetDrag.extension)} choose={chooseTarget} chooseColumn={chooseColumn} preview={preview}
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
        simulationSettings={configurationOnly ? {drawText:project.simulationRuns ?? defaultSimulationRuns,
          change:simulationRuns => update({...project, simulationRuns, confirmed:false}),
          independenceStatement, ready:readyToRun, issue:runIssue} : undefined}
        confirm={confirm} canCalculate={Boolean(validation.engine) && !hasPending} error={configurationError}/>
      {configurationOnly && project.confirmed && confirmedValidation.engine && distributionPanel({
        mapping: project.mapping, edits: project.edits, resolve, inspect, slots: simulationSlots, distributions,
      })}
      </div>
      <div className="workspace-output">
      <section data-workspace-panel="model">
        <PanelHeading title="Data & Model" id="economic-model-content" open={groups.model} disabled={modelLocked} toggle={() => toggleGroup('model')}>
          {configurationOnly && groups.model && <div className="worksheet-zoom" role="group" aria-label="Worksheet zoom" data-independent-control>
            <button type="button" className="scenario-icon-action" aria-label="Zoom out worksheet" data-tooltip="Zoom out worksheet"
              disabled={worksheetZoom === 60} onClick={() => setWorksheetZoom(value => Math.max(60, value - 10))}>−</button>
            <output aria-label="Current worksheet zoom">{worksheetZoom}%</output>
            <button type="button" className="scenario-icon-action" aria-label="Zoom in worksheet" data-tooltip="Zoom in worksheet"
              disabled={worksheetZoom === 150} onClick={() => setWorksheetZoom(value => Math.min(150, value + 10))}>+</button>
            <IconAction icon="restoreLayout" label="Restore layout" className="scenario-icon-action simulation-restore-layout"
              disabled={!layout.changed} onClick={layout.reset}/>
          </div>}
        </PanelHeading>
        <div id="economic-model-content" hidden={!groups.model}>
          <form className="data-model-toolbar" onSubmit={applyEdit}>

          <select aria-label="Worksheet" data-tooltip={sheetName} value={sheetName} onChange={event => chooseSheet(event.target.value)}>
            {validation.sheets.map(({ name }) => <option key={name}>{name}</option>)}</select>
            <output aria-label="Selected cell">{edit?.ref.cell ?? selected?.cell ?? '—'}</output>
            <input aria-label="Formula / value"
              data-correction-state={correctionState}
              data-tooltip={correctionState === 'confirmed' ? 'Confirmed model correction' :
                correctionState === 'applied' ? 'Edit applied. Confirm model corrections to update the project.' : undefined} readOnly={addingVariables || Boolean(parameterEditor) || !correcting || (!edit && (!selected || selection.length !== 1))}
              value={edit?.value ?? (selectedCell?.formula !== undefined ? '=' + selectedCell.formula.replace(/^=/, '') : selectedCell?.value ?? '')}
              onChange={(event) => setEdit({ ...edit, ref: edit?.ref ?? selected, value: event.target.value })}/>
            <IconAction data-independent-control icon="reset" label="Undo model correction" disabled={!corrections.length} onClick={undoCorrection}/>
            {correcting && edit !== null && <IconAction icon="check" label="Apply model edit" type="submit"/>}
          </form>
          {configurationOnly && <ul className="simulation-worksheet-roles" aria-label="Worksheet role legend">
            {Object.entries(worksheetRoles).map(([id, label]) => <li key={id} data-worksheet-role={id}>{label}</li>)}
          </ul>}
          {disjoint && targets.length > 0 && !preview && <div className="simulation-disjoint-mapping" data-independent-control>
            <span role="status">{selection.length} of {targets.length} worksheet cells. Pick in mapping-table order.</span>
            <button type="button" onClick={applyDisjointSelection} disabled={selection.length !== targets.length}>Review selection</button>
            <button type="button" onClick={clearSelection}>Cancel</button>
          </div>}
          <div className="sheet-scroll" role="region" aria-label="Worksheet cells" tabIndex={0}
            data-dragging={Boolean(sheetDrag.extension)} {...sheetDrag.handlers}>
            <table className="sheet-grid" style={{ width: widths.reduce((sum, width) => sum + width, 46), minWidth: 0,
              zoom: configurationOnly ? worksheetZoom / 100 : undefined }}>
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
                      setColumnWidth(i, columnDrag.current.width + (event.clientX - columnDrag.current.x) * 100 / worksheetZoom);
                  }} onLostPointerCapture={() => { columnDrag.current = null; }} onKeyDown={(event) => {
                    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                    event.preventDefault(); setColumnWidth(i, width + (event.key === 'ArrowLeft' ? -8 : 8));
                  }}/></th>)}</tr></thead>
              <tbody>{Array.from({ length: rowCount }, (_, row) => <tr key={row}><th scope="row">{row + 1}</th>
                {Array.from({ length: colCount }, (_, col) => {
                  const cell = columnName(col + 1) + (row + 1), ref = { sheet: sheetName, cell };
                  const resolvedValue = resolve(ref);
                  const value = fmt(resolvedValue);
                  const inline = configurationOnly && edit?.inline && keyOf(edit.ref) === keyOf(ref);
                  const range = inRectangle(...selectedPoints, sheetName, row + 1, col + 1);
                  const cellRoles = roles?.get(keyOf(ref));
                  const roleText = cellRoles?.map(role => worksheetRoles[role]).join(', ');
                  return <td key={col} aria-label={[cell, value, roleText].filter(Boolean).join(' ')} data-cell={cell}
                    data-worksheet-role={cellRoles?.[0]} data-tooltip={roleText}
                    data-disjoint-selected={disjoint && selectionKeys.has(keyOf(ref)) ? '' : undefined}
                    data-text={typeof resolvedValue === 'string' ? '' : undefined}
                    data-sheet-row={row + 1} data-sheet-col={col + 1} data-range={range ?? undefined}
                    tabIndex={selected?.sheet === sheetName ? selected.cell === cell ? 0 : -1 : cell === 'A1' ? 0 : -1}
                    aria-selected={selectionKeys.has(keyOf(ref))} onClick={(event) => {
                      if (event.detail === 1) inlineCandidate.current = !addingVariables && !targets.length && !preview && !parameterEditor ? keyOf(ref) : null;
                      choose(row + 1, col + 1, event);
                    }}
                    onDoubleClick={configurationOnly ? event => {
                      if (event.shiftKey || event.ctrlKey || event.metaKey || inlineCandidate.current !== keyOf(ref) ||
                          addingVariables || !correcting || targets.length || preview || parameterEditor || edit || selection.length !== 1 ||
                          !selectionKeys.has(keyOf(ref))) return;
                      const source = inspect(ref);
                      const value = source?.formula === undefined ? String(source?.value ?? '') : '=' + source.formula.replace(/^=/, '');
                      setEdit({ ref, value, initial:value, inline:true });
                      setError('');
                    } : undefined}
                    onKeyDown={(event) => {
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
                      onChange={event => setEdit({ ...edit, value:event.target.value })}
                      onKeyDown={event => {
                        event.stopPropagation();
                        if (event.key === 'Enter') { if (!applyEdit(event)) return; }
                        else if (event.key === 'Escape') { event.preventDefault(); setEdit(null); setError(''); }
                        else return;
                        event.currentTarget.closest('td').focus();
                      }}/>
                      : resolvedValue === null ? value : formatExcelValue(resolvedValue, sheet.cells[cell]?.format)}</td>;
                })}</tr>)}</tbody>
            </table>
          </div>
          {(correcting || hasPending) && <div className="configuration-confirm model-confirm" data-independent-control>
            {error && <p role="alert" className="configuration-error">{error}</p>}
            {hasPending && (configurationOnly ? <IconAction icon="close" label="Discard corrections" onClick={finishCorrection}/>
              : <button type="button" onClick={finishCorrection}>Discard corrections</button>)}
            <IconAction icon="check" label="Confirm Model Corrections" disabled={!hasPending} onClick={confirmCorrections}
              {...(configurationOnly ? {'data-tooltip':'Confirm corrections', 'data-confirmed':Boolean(pendingEdits && edit === null && !error)} : {})}/>
          </div>}
        </div>
        {configurationOnly && groups.model && <button type="button" className="simulation-resize-corner"
          aria-label="Resize Data and Model workspace" data-tooltip="Resize Data & Model workspace" data-independent-control
          {...layout.pointer('corner')} onKeyDown={layout.cornerKeys}/>}
        {!hasPending && confirmedValidation.analysisError && <p role="alert">Analysis unavailable. Review the model for {confirmedValidation.analysisError}</p>}
      </section>
      </div>
    </div>
    {configurationOnly && renderSimulationGroups?.({ groups, toggleGroup, targets:simulationTargets, slots:simulationSlots })}
    {!configurationOnly && <>
    <div className="workspace-group" data-group="results">
      <div className="workspace-controls">
      <section className="what-if-panel">
        <PanelHeading title="What-If Analysis" id="what-if-content" disabled={!available.results} open={inputsOpen} toggle={() => toggleResultsPanel('results')}/>
        <div id="what-if-content" hidden={!inputsOpen}>
          {configured && <WhatIfInputs analysis={configured} trial={trial} baseline={baseline} inspect={inspect} selected={sensitivityVariable?.key}
            change={(key, value) => { setTrial((prior) => ({ ...prior, [key]: value })); setCurveKey(key); }}
            reset={() => setTrial({})}/>}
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
            choose={setCurveKey} inspect={inspect} open={sensitivityOpen}/>}
        </div>
      </section>
      </div>
    </div>
    <div className="workspace-group" data-group="decision">
      <div className="workspace-controls">
      <section className="decision-panel">
        <PanelHeading title="De-risking Analysis — Decision Alternatives" id="decision-input-content" disabled={!available.decision} open={decisionsOpen}
          toggle={() => toggleGroup('decision')}>
          {decisionsOpen && <IconAction icon="reset" label="Reset alternative decision" onClick={() => {
            setDecisionEdits(Object.fromEntries(Object.entries(decisions).map(([key, decision]) =>
              [key, resetDecision(decision, originals[key])])));
            setDecisionReset((prior) => prior + 1);
          }}/>}
        </PanelHeading>
        <div id="decision-input-content" hidden={!decisionsOpen}>
          {canDecide && <DecisionAlternatives analysis={configured} decisions={decisions} inspect={inspect}
            resetToken={decisionReset} change={(key, value) => setDecisionEdits((prior) => ({ ...prior, [key]: value }))}/>}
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
        <div id="management-perspective-content" hidden={!advisorOpen}><ManagementPerspective insights={insights} result={advisorResult} setResult={setAdvisorResult}
          businessContext={project.businessContext ?? ''}
          onBusinessContext={(businessContext) => update({ ...project, businessContext })}
          managementActions={project.managementActions ?? ''}
          onManagementActions={(managementActions) => update({ ...project, managementActions })}/></div>
      </section>
      </div>
    </div>

    </>}
  </div>;
}
