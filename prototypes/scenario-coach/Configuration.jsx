import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import DistributionCurve, { chartDistribution } from './simulation-review/DistributionCurve.jsx';
import { MappingGuidance, useConfigurationPopup } from './simulation-review/ConfigurationPopup.jsx';
import { distributionNames, displayParameter, parameterFields, readParameter } from './simulation-review/distributions.js';
import IconAction from './IconAction.jsx';
import MappingPreview from './MappingPreview.jsx';
import { PanelHeading } from './WhatIfWorkspace.jsx';
import { inRectangle, useGridDrag } from './grid-selection.js';
import { addressOf, keyOf } from './mapped-analysis.js';
import { formatExcelValue } from './excel-display.js';
import { promoteObjective, singlePrimaryIndex } from './configuration-review.js';
import { replaceInputs } from './mapping-transaction.js';

const at = (items, i, change) => items.map((item, index) => index === i ? change(item) : item);
const field = (category, i, property) => (mapping, value) =>
  ({ ...mapping, [category]: at(mapping[category], i, (item) => ({ ...item, [property]: value })) });
const source = (category, i, key) => (mapping, value) =>
  ({ ...mapping, [category]: at(mapping[category], i, (item) => ({ ...item, sources: { ...item.sources, [key]: value } })) });
const remove = (category, i) => (mapping) => ({ ...mapping, [category]: mapping[category].filter((_, index) => i !== index) });

function removeInputs(mapping, category, indexes) {
  const keys = new Set(indexes.map((i) => keyOf(mapping[category][i].input)));
  if (category !== 'variables') return { ...mapping, [category]: mapping[category].filter((_, i) => !indexes.includes(i)) };
  const related = 'scenarios';
  return { ...mapping, [category]: mapping[category].filter((_, i) => !indexes.includes(i)),
    [related]: mapping[related].map((item) => ({ ...item,
      sources: Object.fromEntries(Object.entries(item.sources).filter(([key]) => !keys.has(key))) })) };
}

const replaceInput = (group, index) => (mapping, ref) => replaceInputs(mapping, [{ group, index, ref }]);

export default function Configuration({ project, resolve, inspect, editing, focus, choose, chooseColumn, preview,
  applyPreview, toggleSuggestion, cancelPreview, retainAssumption, clear, undo, canUndo, change, confirm, canCalculate, error, review,
  open, collapseDisabled, togglePanel, configurationOnly, parameterConfig, worksheetSelected, simulationSettings }) {
  const mapping = project.mapping;
  const registry = new Map();
  const section = useRef(null);
  const [direct, setDirect] = useState(null);
  const [typePicker, setTypePicker] = useState(null);
  const editor = parameterConfig?.editor;
  const [editorAnchor, setEditorAnchor] = useState(null);
  const [hover, setHover] = useState(null);
  const timer = useRef(null);
  const editorPopup = useConfigurationPopup(editor && editorAnchor, 'editor');
  const hoverPopup = useConfigurationPopup(hover?.anchor, 'hover');
  const editorChart = editor && chartDistribution(editor, resolve);
  const unapplied = editor && (editor.history.length > 0 || parameterConfig.distributions[editor.key]?.kind !== editor.kind);
  function clearHover() { clearTimeout(timer.current); setHover(null); }
  useEffect(() => { clearHover(); }, [editor, focus, preview]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const guidanceAnchor = configurationOnly && open && !preview && !worksheetSelected && !direct && focus.length
    ? section.current?.querySelector('[data-mapping-id="' + focus.at(-1).id + '"]') : null;
  const selectedParameter = editor && focus.length === 1 && focus[0].type === 'parameter' ? focus[0].parameter : null;
  function editParameter(parameter) {
    const value = editor.sources[parameter] ? resolve(editor.sources[parameter]) : editor.parameters[parameter];
    setDirect({ editor:editor.key, kind:editor.kind, parameter, text:Number.isFinite(value) ? String(value) : '' });
  }
  function editDistribution(input, label, kind, event) {
    setEditorAnchor(event.currentTarget.closest('tr')?.querySelector('.simulation-parameter-summary'));
    clearHover();
    setDirect(null);
    if (parameterConfig.openParameters(input, label, kind)) {
      pendingSelection.current = ['parameters:1:0', 'parameters:1:' + (parameterFields[kind].length - 1)];
    }
  }
  const pendingSelection = useRef(null);
  useLayoutEffect(() => {
    if (!pendingSelection.current) return;
    const [firstId, lastId] = pendingSelection.current;
    pendingSelection.current = null;
    const first = registry.get(firstId);
    const last = lastId && registry.get(lastId);
    if (!first) return;
    if (last) choose(last, { shiftKey:true }, registry, first);
    else choose(first);
    section.current.querySelector('[data-mapping-id="' + firstId + '"]')?.focus();
  });
  const drag = useGridDrag('[data-mapping-id]', (first, last, additive) => {
    const anchor = registry.get(first.dataset.mappingId), target = registry.get(last.dataset.mappingId);
    if (anchor && target) choose(target, { shiftKey: true, ctrlKey: additive }, registry, anchor);
  });
  const hasScenarioMapping = (item) => item.name || Object.values(item.sources).some(Boolean);
  const scenarioName = (item, i) => resolve(item.name) || (hasScenarioMapping(item) ? 'Scenario ' + (i + 1) : '—');
  const decisionName = (item, i) => resolve(item.name) || 'Decision ' + (i + 1);
  const measure = [mapping.objective, ...mapping.secondary];
  const primaryChosen = mapping.primaryChosen ?? project.confirmed;
  const singlePrimary = singlePrimaryIndex(mapping, (ref) => Number.isFinite(resolve(ref)));
  const primarySheet = mapping.variables.find(({ input }) => input)?.input.sheet ??
    mapping.inputs.find(({ input }) => input)?.input.sheet ?? mapping.objective.cells[0]?.sheet;
  const pair = (table, row, col, group, index, role, patch) => ({ id: table + ':' + row + ':' + col, group, index, role, patch });
  const hasSharedInput = mapping.variables.some(({ input }) => input && mapping.scenarios.some((scenario) =>
    keyOf(scenario.sources[keyOf(input)]) === keyOf(input)));

  function cell(table, row, col, title, ref, patch, { type = 'numeric', required = false, show, pairing, column = false,
    contextSheet = primarySheet, scope, actions, className, inputTarget, context, scenario, scenarioHeader, parameter } = {}) {
    const target = { id: table + ':' + row + ':' + col, table, row, col, title, ref, patch, type, required, pairing, inputTarget, context, scenario, scenarioHeader, parameter };
    registry.set(target.id, target);
    const value = resolve(ref);
    const invalid = Boolean(ref && (type === 'label' ? typeof value !== 'string' || !value.trim() :
      !Number.isFinite(value) || (['decision', 'variable'].includes(type) && inspect(ref)?.formula !== undefined)));
    const status = invalid ? 'Invalid reference' : !ref ? 'Missing mapping' : project.confirmed ? 'Confirmed' : 'Suggested';
    const active = focus.some(({ id }) => id === target.id);
    const endpoints = drag.extension?.map((element) => registry.get(element.dataset.mappingId));
    const range = endpoints ? inRectangle(...endpoints, table, row, col) :
      active ? inRectangle(focus[0], focus.at(-1), table, row, col) : null;
    const crossSheet = configurationOnly && ref && contextSheet && ref.sheet !== contextSheet;
    const reference = crossSheet ? addressOf(ref) : ref?.cell;
    const text = show ?? reference ?? '—';
    const label = title + ': ' + text + ' · ' + status;
    const detail = ref ? formatExcelValue(value, inspect(ref)?.format) : '';
    const display = <>{text}{show && ref && <small>{reference}</small>}
      {!configurationOnly && ref && contextSheet && ref.sheet !== contextSheet && <sup aria-hidden="true">↗</sup>}
      {invalid && <small>Invalid reference</small>}</>;
    const Tag = scope ? 'th' : 'td';
    const select = (event) => {
      if (event.target.closest('button')) return;
      if (!column) choose(target, event, registry);
      else chooseColumn([...registry.values()].filter((item) => item.table === table && item.col === col && item.row > 0), target);
    };
    return <Tag scope={scope} key={target.id} className={['mapping-entry', className].filter(Boolean).join(' ')}
      data-status={status} data-review={review.includes(target.id) || undefined}
      data-mapping-id={target.id} data-range={range ?? undefined}
      tabIndex={0} aria-label={label + (ref ? ' · ' + addressOf(ref) : '')}
      aria-selected={active} onClick={select}
      onDoubleClick={parameter && !preview ? () => editParameter(parameter) : undefined}
      onKeyDown={(event) => {
        if (parameter && event.key === 'F2' && !preview) { event.preventDefault(); editParameter(parameter); return; }
        if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); select(event); }
      }}>
      {display}{actions}{detail && <span className="mapping-tooltip" aria-hidden="true">{detail}</span>}
    </Tag>;
  }
  const icon = (kind, label, action, disabled = false) =>
    <IconAction icon={kind} label={label} onClick={action} disabled={disabled || Boolean(preview)}/>;
  function append(category, item, selection) {
    pendingSelection.current = [selection];
    change({ ...mapping, [category]: [...mapping[category], item] });
  }
  const changeMeasure = (i, action) => (prior, value) => i === 0
    ? { ...prior, objective: action(prior.objective, value) }
    : { ...prior, secondary: at(prior.secondary, i - 1, (item) => action(item, value)) };
  const mapOutput = (i) => changeMeasure(i, (item, value) => ({ ...item, cells: [value] }));

  const canRetain = focus.length === 1 && focus[0].scenario && review.includes(focus[0].id) && Number.isFinite(resolve(focus[0].ref));
  return <section ref={section} className="configuration-panel" data-workspace-panel="configuration"
    data-dragging={Boolean(drag.extension)} data-extending={focus.length > 1} {...drag.handlers}>
    <PanelHeading title="Analysis Configuration" id="configuration-content" open={open} disabled={collapseDisabled} toggle={togglePanel}>
      {open && <div className="configuration-header">
      <p className={error ? 'configuration-error' : 'note'} role={error ? 'alert' : 'status'}>{error || (editing ?
        focus.length === 1 ? 'Select ' + (focus[0].type === 'label' ? 'an Excel text cell.' : 'a numeric Excel cell.') :
        focus.length ? 'Select a matching Excel range.' : review.length ? 'Mappings updated. Review the highlighted cells.' : 'Select a configuration cell.' :
        project.confirmed ? '' : review.length ? 'Review highlighted cells before confirming.' : 'Review the suggested configuration')}</p>
      <IconAction data-independent-control icon="reset" label="Undo mapping change" disabled={!canUndo} onClick={undo}/>
      </div>}
    </PanelHeading>
    <div id="configuration-content" hidden={!open}>
    {!preview && (focus[0]?.heading || (focus.length === 1 && focus[0].ref && !focus[0].required)) &&
      <div className="configuration-instructions">
        {focus[0]?.heading && <button onClick={() => choose(focus[0].heading)}>Map scenario name</button>}
        {focus.length === 1 && focus[0].ref && !focus[0].required && <button onClick={clear}>Clear mapping</button>}
        {canRetain && <button onClick={retainAssumption}>Keep current assumption</button>}
      </div>}
    {editor && <div ref={editorPopup} className="simulation-parameter-editor" role="dialog" aria-labelledby="parameter-editor-title">
      <h3 id="parameter-editor-title">{editor.label} · {distributionNames[editor.kind]}</h3>
      {editor.kind === 'pert' && <p className="note">Beta-PERT uses a fixed shape weight of 4.</p>}
      <div className="table-wrap"><table className="mapping-table" aria-label="Distribution parameter cells">
        <thead><tr>{parameterFields[editor.kind].map(([key,title]) => <th key={key} scope="col">{title}</th>)}</tr></thead>
        <tbody><tr>{parameterFields[editor.kind].map(([key,title], col) => {
          const ref = editor.sources[key];
          return cell('parameters', 1, col, title, ref, null, { parameter:key, type:'parameter', required:true,
            show:displayParameter(ref ? resolve(ref) : editor.parameters[key], editor.units) });
        })}</tr></tbody>
      </table></div>
      {direct?.editor === editor.key && direct.kind === editor.kind && <form onSubmit={event => {
        event.preventDefault();
        try {
          const sources = {...editor.sources};
          delete sources[direct.parameter];
          parameterConfig.changeParameters({...editor.parameters, [direct.parameter]:readParameter(direct.text, editor.units)}, sources);
          setDirect(null);
        } catch (failure) { parameterConfig.setError(failure.message); }
      }}>
        <label>Edit {parameterFields[editor.kind].find(([key]) => key === direct.parameter)[1]}
          <input type="text" inputMode="decimal" autoFocus value={direct.text} onChange={event =>
            setDirect({...direct, text:event.target.value})}/>
        </label>
        {editor.units === 'percent' && <p className="note">Enter percentages or equivalent decimals.</p>}
        {editor.sources[direct.parameter] && <p className="note">The worksheet supplies this value. Setting a standalone assumption removes the link.</p>}
        <button type="submit">{editor.sources[direct.parameter] ? 'Set standalone assumption' : 'Set value'}</button>
        <button type="button" onClick={() => setDirect(null)}>Cancel entry</button>
      </form>}
      {editorChart.distribution ? <DistributionCurve distribution={editorChart.distribution} units={editor.units}/>
        : <p className="note">{editorChart.message}</p>}
      {error && <p role="alert" className="configuration-error">{error}</p>}
      <div className="configuration-confirm simulation-parameter-actions">
        <IconAction icon="pencil" label="Edit selected value" disabled={!selectedParameter || Boolean(preview)} onClick={() => editParameter(selectedParameter)}/>
        <IconAction icon="reset" label="Undo parameter edit" disabled={!editor.history.length} onClick={() => { setDirect(null); parameterConfig.undoParameters(); }}/>
        <IconAction icon="check" label="Apply parameters" data-confirmed={Boolean(editorChart.distribution && unapplied && !direct && !preview)}
          disabled={!editorChart.distribution || Boolean(preview) || Boolean(direct)} onClick={parameterConfig.applyParameters}/>
        <IconAction icon="close" label="Cancel" onClick={() => { setDirect(null); parameterConfig.closeParameters(); }}/>
      </div>
    </div>}
    {guidanceAnchor && <MappingGuidance key={focus.map(({id}) => id).join(' ')} anchor={guidanceAnchor} targets={focus}/>}
    {hover && !editor && !focus.length && !preview && <div className="simulation-distribution-hover mapping-preview" ref={hoverPopup}>
      <strong>{hover.label} · {distributionNames[hover.distribution.kind]}</strong>
      <DistributionCurve distribution={hover.distribution} units={hover.units}/>
    </div>}
    {preview && <MappingPreview preview={preview} panel={section} apply={applyPreview} cancel={cancelPreview}
      toggle={toggleSuggestion} resolve={resolve} inspect={inspect}/>}
    <details open><summary>{configurationOnly ? "Uncertain Variables & Distributions" : "Uncertain Variables & Scenarios"}</summary>
      {!configurationOnly && <div className="scenario-table-actions">
        {icon('plus', 'Add scenario', () => append('scenarios', { name: null, sources: {} },
          'scenarios:0:' + (mapping.scenarios.length + 2)), mapping.scenarios.length >= 20)}
      </div>}
      {primarySheet && <p className="note mapping-worksheet">Worksheet: {primarySheet}</p>}
      <div className="table-wrap"><table className={'mapping-table compact-mapping' + (configurationOnly ? ' simulation-distribution-table' : '')} aria-label={configurationOnly ? "Uncertain Variables" : "Uncertain Variables and Scenarios"}>
        {configurationOnly && <colgroup><col/><col/><col/><col/></colgroup>}
        <thead><tr><th className="mapping-group" scope="colgroup" colSpan={2}>
          {configurationOnly ? 'Uncertain Variables' : 'Variables'}
          {simulationSettings && <span className="mapping-info" tabIndex={0}
            aria-label={simulationSettings.independenceStatement} data-tooltip={simulationSettings.independenceStatement}>ⓘ</span>}
        </th>
          {parameterConfig && <th scope="colgroup" colSpan={2} className="mapping-group scenario-divider">Distributions</th>}
          {mapping.scenarios.length > 0 && <th scope="colgroup" colSpan={mapping.scenarios.length} className="mapping-group scenario-divider">Scenarios</th>}</tr>
        <tr><th scope="col">Label</th><th scope="col">Input {hasSharedInput && <span tabIndex={0} className="mapping-info"
          data-tooltip="A model input may also supply a scenario assumption. The Coach supports this relationship automatically."
          aria-label="A model input may also supply a scenario assumption. The Coach supports this relationship automatically.">ⓘ</span>}</th>{parameterConfig && <><th scope="col">Type</th><th scope="col">Parameters</th></>}{mapping.scenarios.map((item, i) =>
          cell('scenarios', 0, i + 2, 'Scenario name ' + (i + 1), item.name, field('scenarios', i, 'name'),
            { scope: 'col', className: i === 0 ? 'scenario-divider' : undefined, type: 'label', show: scenarioName(item, i),
              column: Boolean(hasScenarioMapping(item)), scenarioHeader: i,
              actions: icon('minus', 'Remove scenario ' + (resolve(item.name) || (i + 1)), () => change(remove('scenarios', i)(mapping))) }))}</tr></thead>
        <tbody>{mapping.variables.map((item, i) => {
          const name = resolve(item.label) || item.input?.cell || 'Variable ' + (i + 1);
          const indicator = inspect(item.input)?.formula !== undefined;
          const applied = item.input && parameterConfig?.distributions[keyOf(item.input)];
          const kind = applied?.kind ?? 'triangular';
          const distributionDisabled = !item.input || indicator || Boolean(editor) || Boolean(preview) || Boolean(focus.length);
          const pickerOpen = !distributionDisabled && typePicker?.row === i;
          const togglePicker = (event) => {
            const {left, bottom, top} = event.currentTarget.getBoundingClientRect();
            setTypePicker(pickerOpen ? null : {row:i, left:Math.min(left, window.innerWidth - 140),
              top:bottom + 155 < window.innerHeight ? bottom : Math.max(0, top - 155)});
          };
          return <tr key={i}>
            {cell('scenarios', i + 1, 0, 'Label for ' + name, item.label, field('variables', i, 'label'), { type: 'label', show: resolve(item.label) || '—',
              scope: 'row', pairing: pair('scenarios', i + 1, 1, 'variables', i, 'label', replaceInput('variables', i)),
              actions: icon('minus', 'Remove variable ' + name, () => change(removeInputs(mapping, 'variables', [i]))) })}
          {cell('scenarios', i + 1, 1, 'Variable input for ' + name, item.input, replaceInput('variables', i), { type: 'variable', required: true,
            show: configurationOnly && !item.input && item.displayedInput ? 'Review ' + item.displayedInput.cell : undefined,
            inputTarget: { group: 'variables', index: i }, context: resolve(item.label) || 'Variable ' + (i + 1),
            pairing: pair('scenarios', i + 1, 0, 'variables', i, 'input', field('variables', i, 'label')) })}
          {parameterConfig && <>
            <td className="scenario-divider simulation-distribution-cell" tabIndex={distributionDisabled ? undefined : 0}
              aria-label={'Distribution for ' + name + ': ' + distributionNames[kind]}
              aria-expanded={distributionDisabled ? undefined : pickerOpen}
              onClick={distributionDisabled ? undefined : event => {
                if (event.target === event.currentTarget) togglePicker(event);
              }}
              onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setTypePicker(null); }}
              onKeyDown={event => {
                if (event.key === 'Escape' && pickerOpen) {
                  event.stopPropagation(); setTypePicker(null); event.currentTarget.focus();
                } else if (!distributionDisabled && event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) {
                  event.preventDefault(); togglePicker(event);
                }
              }}>
              {distributionNames[kind]}
              {pickerOpen && <div className="simulation-distribution-picker" popover="manual" role="group"
                ref={node => { if (node && !node.matches(':popover-open')) node.showPopover(); }}
                style={{left:typePicker.left, top:typePicker.top}} aria-label={'Choose distribution for ' + name}>
                <select aria-label="Distribution type" size={4} value={kind} autoFocus onClick={event => {
                  if (event.target.tagName === 'OPTION') {
                    setTypePicker(null); editDistribution(item.input, name, event.target.value, event);
                  }
                }} onChange={event => { setTypePicker(null); editDistribution(item.input, name, event.target.value, event); }}>
                  {Object.entries(distributionNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>}
            </td>
            <td className="simulation-distribution-cell simulation-parameter-summary" tabIndex={distributionDisabled ? undefined : 0}
              aria-label={'Parameters for ' + name}
              onPointerEnter={event => {
                if (distributionDisabled || !applied || event.pointerType !== 'mouse') return;
                const {distribution} = chartDistribution(applied, resolve);
                if (!distribution) return;
                const anchor = event.currentTarget;
                timer.current = setTimeout(() => setHover({anchor, label:name, units:applied.units, distribution}), 300);
              }}
              onPointerLeave={clearHover}
              onClick={distributionDisabled ? undefined : event => editDistribution(item.input, name, kind, event)}
              onKeyDown={event => {
                if (!distributionDisabled && ['Enter', ' '].includes(event.key)) {
                  event.preventDefault(); editDistribution(item.input, name, kind, event);
                }
              }}>
              {applied ? parameterFields[kind].map(([key, title]) =>
                ({minimum:'Min', mode:'Likely', maximum:'Max', standardDeviation:'SD'}[key] ?? title) + ': ' + displayParameter(applied.sources?.[key] ? resolve(applied.sources[key]) : applied.parameters[key],
                  applied.units ?? (inspect(item.input)?.format?.includes('%') ? 'percent' : 'number'))).join(' · ') : '—'}
            </td>
          </>}
          {mapping.scenarios.map((scenario, j) => {
            const ref = scenario.sources[keyOf(item.input)];
            const className = j === 0 ? 'scenario-divider' : undefined;
            if (!item.input || indicator) return <td key={j} className={className}>{indicator ? 'Calculated' : '—'}</td>;
            return cell('scenarios', i + 1, j + 2, name + ' for ' + scenarioName(scenario, j),
              ref, source('scenarios', j, keyOf(item.input)), { className, contextSheet: scenario.name?.sheet, scenario: true });
          })}</tr>;
        })}</tbody>
      </table></div>
      {icon('plus', 'Add variable', () => append('variables', { input: null, label: null },
        'scenarios:' + (mapping.variables.length + 1) + ':1'), mapping.variables.length >= 12)}

    </details>
    <details open><summary>Decision Variables</summary>
      <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label="Decision Variables">
        {configurationOnly && <colgroup><col/><col/></colgroup>}
        <thead><tr><th scope="col">Label</th><th scope="col">Input</th></tr></thead>
        <tbody>{mapping.inputs.map((item, i) => {
          const title = resolve(item.label) || item.input?.cell || 'Decision variable ' + (i + 1);
          return <tr key={i}>
            {cell('decisions', i, 0, 'Decision label for ' + title, item.label, field('inputs', i, 'label'),
              { scope: 'row', type: 'label', show: resolve(item.label) || '—', pairing: pair('decisions', i, 1, 'inputs', i, 'label', replaceInput('inputs', i)),
                actions: icon('minus', 'Remove decision variable ' + title, () => change(removeInputs(mapping, 'inputs', [i]))) })}
            {cell('decisions', i, 1, 'Decision input for ' + title, item.input, replaceInput('inputs', i),
            { type: 'decision', required: true, inputTarget: { group: 'inputs', index: i }, context: resolve(item.label) || 'Decision input ' + (i + 1),
              pairing: pair('decisions', i, 0, 'inputs', i, 'input', field('inputs', i, 'label')) })}</tr>;
        })}</tbody>
      </table></div>
      {icon('plus', 'Add decision variable', () => append('inputs', { input: null, label: null },
        'decisions:' + mapping.inputs.length + ':1'), mapping.inputs.length >= 12)}
    </details>
    <details open><summary>Objectives &amp; Outputs</summary>
      <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label="Objectives and Outputs">
        {configurationOnly && <colgroup><col/><col/><col/></colgroup>}
        <thead><tr><th scope="col">Output label</th><th scope="col">Output Cell</th><th scope="col" className="objective-column" tabIndex={configurationOnly ? 0 : undefined}
          data-tooltip={configurationOnly ? 'Select one economic output for simulation.' : 'Select the economic outcome that matters most to your decision.'}>
          {configurationOnly ? 'Simulate' : 'Primary'}</th></tr></thead>
        <tbody>{measure.map((item, i) => {
          const title = resolve(item.label) || '—';
          if (item.removed) return null;
          return <tr key={i}>{cell('outputs', i, 0, 'Output label ' + (i + 1), item.label,
            changeMeasure(i, (output, label) => ({ ...output, label })), { scope: 'row', type: 'label', show: title,
              pairing: pair('outputs', i, 1, 'outputs', i, 'label', mapOutput(i)) })}
          {cell('outputs', i, 1, 'Map output cell', item.cells[0], mapOutput(i), { context: resolve(item.label) || 'Output row ' + (i + 1), pairing: pair('outputs', i, 0, 'outputs', i, 'output',
            changeMeasure(i, (output, label) => ({ ...output, label }))) })}
          <td><div className="mapping-slot objective-controls"><label className="objective-radio"><input type="radio" name="primary-output" aria-label={'Make ' + title + ' primary'}
            checked={singlePrimary >= 0 ? i === singlePrimary : i === 0 && primaryChosen &&
              (!configurationOnly || Number.isFinite(resolve(item.cells[0])))}
            disabled={singlePrimary === i || !item.cells[0] || (configurationOnly && !Number.isFinite(resolve(item.cells[0])))} onChange={() => change(i === 0
              ? { ...mapping, primaryChosen: true } : promoteObjective(mapping, i - 1))}/></label>
            {icon('minus', 'Remove output ' + title, () => change(i === 0
              ? { ...mapping, objective: { label: null, cells: [], removed: true }, primaryChosen: false }
              : remove('secondary', i - 1)(mapping)))}
          </div></td></tr>;
        })}</tbody>
      </table></div>
      {icon('plus', 'Add output', () => append('secondary', { label: null, cells: [] },
        'outputs:' + (mapping.secondary.length + 1) + ':1'), mapping.secondary.length >= 5)}
    </details>
    {simulationSettings && <label className="simulation-runs"><span>Simulation runs</span>
      <input inputMode="numeric" maxLength={20} value={simulationSettings.drawText} onChange={event => simulationSettings.change(event.target.value)}/>
    </label>}
    <div className="configuration-confirm">
      <span role="status">{simulationSettings ? 'Confirm & run simulation' : project.confirmed ? 'Configuration confirmed' : 'Configuration requires review'}</span>
      <IconAction data-independent-control icon="check" label={simulationSettings ? 'Confirm & run simulation' : 'Confirm Configuration'}
        data-confirmed={simulationSettings ? simulationSettings.ready && canCalculate && !preview : project.confirmed}
        disabled={!canCalculate || Boolean(preview)} onClick={confirm}/>
    </div>
    </div>
  </section>;
}
