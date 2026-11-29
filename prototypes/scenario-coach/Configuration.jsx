import React, { useLayoutEffect, useRef, useState } from 'react';
import IconAction from './IconAction.jsx';
import MappingPreview from './MappingPreview.jsx';
import { PanelHeading } from './WhatIfWorkspace.jsx';
import { inRectangle, useGridDrag } from './grid-selection.js';
import { addressOf, keyOf } from './mapped-analysis.js';
import { formatExcelValue } from './excel-display.js';
import { promoteObjective, singlePrimaryIndex } from './configuration-review.js';
import { replaceInputs } from './mapping-transaction.js';
import { addCategories, countMappings } from './configuration-add.js';

function DecisionChoice({ title, decision, save, disabled }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const cancel = () => { setDraft(null); setError(''); };
  const label = 'Alternative value for ' + title;
  if (draft === null || disabled) return <button type="button" className="inline-choice-value" aria-label={label}
    disabled={disabled} data-tooltip="Edit the de-risking alternative in workbook units" onClick={() => setDraft(String(decision.value))}>
    {decision.value}
  </button>;
  return <form className="configuration-inline-form" onSubmit={(event) => {
    event.preventDefault();
    const message = save(draft);
    if (message) setError(message);
    else cancel();
  }} onKeyDown={(event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation(); event.preventDefault(); cancel();
  }}>
    <input autoFocus type="number" step="any" aria-label={label} value={draft}
      onChange={(event) => { setDraft(event.target.value); setError(''); }}/>
    <IconAction icon="check" label="Apply alternative value" type="submit"/>
    <IconAction icon="close" label="Cancel alternative edit" onClick={cancel}/>
    {error && <small role="alert" className="configuration-error">{error}</small>}
  </form>;
}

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
  open, collapseDisabled, togglePanel, adding, beginAdd, confirmAdd, pickCount, incomplete, decisionChoices, setDecisionChoice }) {
  const mapping = project.mapping;
  const registry = new Map();
  const section = useRef(null);
  const pendingSelection = useRef(null);
  useLayoutEffect(() => {
    if (!pendingSelection.current) return;
    const id = pendingSelection.current;
    pendingSelection.current = null;
    const target = registry.get(id);
    if (!target) return;
    choose(target);
    section.current.querySelector('[data-mapping-id="' + id + '"]')?.focus();
  });
  const drag = useGridDrag('[data-mapping-id]', (first, last) => {
    const anchor = registry.get(first.dataset.mappingId), target = registry.get(last.dataset.mappingId);
    if (anchor && target) choose(target, { shiftKey: true }, registry, anchor);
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
    contextSheet = primarySheet, scope, actions, className, inputTarget, context, scenario, scenarioHeader } = {}) {
    const target = { id: table + ':' + row + ':' + col, table, row, col, title, ref, patch, type, required, pairing, inputTarget, context, scenario, scenarioHeader };
    registry.set(target.id, target);
    const value = resolve(ref);
    const invalid = Boolean(ref && (type === 'label' ? typeof value !== 'string' || !value.trim() :
      !Number.isFinite(value) || (['decision', 'variable'].includes(type) && inspect(ref)?.formula !== undefined)));
    const status = invalid ? 'Invalid reference' : !ref ? 'Missing mapping' : project.confirmed ? 'Confirmed' : 'Suggested';
    const active = focus.some(({ id }) => id === target.id);
    const endpoints = drag.extension?.map((element) => registry.get(element.dataset.mappingId));
    const range = endpoints ? inRectangle(...endpoints, table, row, col) :
      active && focus.length === (Math.abs(focus[0].row - focus.at(-1).row) + 1) *
        (Math.abs(focus[0].col - focus.at(-1).col) + 1) ? inRectangle(focus[0], focus.at(-1), table, row, col) : null;
    const text = show ?? (scenario && Number.isFinite(value) ? formatExcelValue(value, inspect(ref)?.format) : ref?.cell) ?? '—';
    const label = title + ': ' + text + ' · ' + status;
    const detail = ref ? formatExcelValue(value, inspect(ref)?.format) : '';
    const display = <>{text}{(show || scenario) && ref && <small>{ref.cell}</small>}
      {ref && contextSheet && ref.sheet !== contextSheet && <sup aria-hidden="true">↗</sup>}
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
      aria-selected={active} onClick={select} onKeyDown={(event) => {
        if (event.target === event.currentTarget && ['Enter', ' ', 'F2'].includes(event.key)) { event.preventDefault(); select(event); }
      }}>
      {display}{actions}{detail && <span className="mapping-tooltip" aria-hidden="true">{detail}</span>}
    </Tag>;
  }
  const icon = (kind, label, action, disabled = false) =>
    <IconAction icon={kind} label={label} onClick={action} disabled={disabled || Boolean(preview || adding)}/>;
  function addRows(category) {
    const { label, limit } = addCategories[category];
    const remaining = limit - countMappings(mapping, category);
    if (adding !== category) return icon('plus', 'Add ' + label.toLowerCase(), () => beginAdd(category), remaining <= 0);
    return <div className="configuration-inline-form" role="group" aria-label={'Add ' + label.toLowerCase()}>
      <span role="status">{pickCount} selected · {remaining} available</span>
      <IconAction icon="check" label="Add selected cells" disabled={!pickCount || pickCount > remaining} onClick={confirmAdd}/>
      <IconAction icon="close" label="Cancel selection" onClick={cancelPreview}/>
    </div>;
  }
  function append(category, item, selection) {
    pendingSelection.current = selection;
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
      <p className={error ? 'configuration-error' : 'note'} role={error ? 'alert' : 'status'}>{error || (adding ? 'Select worksheet cells. Use Shift for ranges and Ctrl or Cmd to add cells.' : editing ?
        focus.length === 1 ? 'Select ' + (focus[0].type === 'label' ? 'an Excel text cell.' : 'a numeric Excel cell.') :
        focus.length ? 'Select a matching Excel range.' : review.length ? 'Mappings updated. Review the highlighted cells.' : 'Select a configuration cell.' :
        project.confirmed ? '' : review.length ? 'Review highlighted cells before confirming.' : 'Review the suggested configuration')}</p>
      <IconAction data-independent-control icon="reset" label="Undo mapping change" disabled={!canUndo || Boolean(adding)} onClick={undo}/>
      </div>}
    </PanelHeading>
    <div id="configuration-content" hidden={!open}>
    {!preview && (focus[0]?.heading || (focus.length === 1 && focus[0].ref && !focus[0].required)) &&
      <div className="configuration-instructions">
        {focus[0]?.heading && <button onClick={() => choose(focus[0].heading)}>Map scenario name</button>}
        {focus.length === 1 && focus[0].ref && !focus[0].required && <button onClick={clear}>Clear mapping</button>}
        {canRetain && <button onClick={retainAssumption}>Keep current assumption</button>}
      </div>}
    {preview && <MappingPreview preview={preview} panel={section} apply={applyPreview} cancel={cancelPreview}
      toggle={toggleSuggestion} resolve={resolve} inspect={inspect}/>}
    <details open><summary>Uncertain Variables &amp; Scenarios</summary>
      <div className="scenario-table-actions">
        {icon('plus', 'Add scenario', () => append('scenarios', { name: null, sources: {} },
          'scenarios:0:' + (mapping.scenarios.length + 2)), mapping.scenarios.length >= 20)}
      </div>
      {primarySheet && <p className="note mapping-worksheet">Worksheet: {primarySheet}</p>}
      <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label="Uncertain Variables and Scenarios">
        <thead><tr><th className="mapping-group" scope="colgroup" colSpan={2}>Variables</th>
          {mapping.scenarios.length > 0 && <th scope="colgroup" colSpan={mapping.scenarios.length} className="mapping-group scenario-divider">Scenarios</th>}</tr>
        <tr><th scope="col">Label</th><th scope="col">Input {hasSharedInput && <span tabIndex={0} className="mapping-info"
          data-tooltip="A model input may also supply a scenario assumption. The Coach supports this relationship automatically."
          aria-label="A model input may also supply a scenario assumption. The Coach supports this relationship automatically.">ⓘ</span>}</th>{mapping.scenarios.map((item, i) =>
          cell('scenarios', 0, i + 2, 'Scenario name ' + (i + 1), item.name, field('scenarios', i, 'name'),
            { scope: 'col', className: i === 0 ? 'scenario-divider' : undefined, type: 'label', show: scenarioName(item, i),
              column: Boolean(hasScenarioMapping(item)), scenarioHeader: i,
              actions: icon('minus', 'Remove scenario ' + (resolve(item.name) || (i + 1)), () => change(remove('scenarios', i)(mapping))) }))}</tr></thead>
        <tbody>{mapping.variables.map((item, i) => {
          const name = resolve(item.label) || item.input?.cell || 'Variable ' + (i + 1);
          const indicator = inspect(item.input)?.formula !== undefined;
          return <tr key={i}>
            {cell('scenarios', i + 1, 0, 'Label for ' + name, item.label, field('variables', i, 'label'), { type: 'label', show: resolve(item.label) || '—',
              scope: 'row', pairing: pair('scenarios', i + 1, 1, 'variables', i, 'label', replaceInput('variables', i)),
              actions: icon('minus', 'Remove variable ' + name, () => change(removeInputs(mapping, 'variables', [i]))) })}
          {cell('scenarios', i + 1, 1, 'Variable input for ' + name, item.input, replaceInput('variables', i), { type: 'variable', required: true,
            inputTarget: { group: 'variables', index: i }, context: resolve(item.label) || 'Variable ' + (i + 1),
            pairing: pair('scenarios', i + 1, 0, 'variables', i, 'input', field('variables', i, 'label')) })}
          {mapping.scenarios.map((scenario, j) => {
            const ref = scenario.sources[keyOf(item.input)];
            const className = j === 0 ? 'scenario-divider' : undefined;
            if (!item.input || indicator) return <td key={j} className={className}>{indicator ? 'Calculated' : '—'}</td>;
            return cell('scenarios', i + 1, j + 2, name + ' for ' + scenarioName(scenario, j),
              ref, source('scenarios', j, keyOf(item.input)), { className, contextSheet: scenario.name?.sheet, scenario: true });
          })}</tr>;
        })}</tbody>
      </table></div>
      {addRows('variables')}
    </details>
    <details open><summary>Decision Variables</summary>
      <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label="Decision Variables">
        <thead><tr><th scope="col">Label</th><th scope="col">Input</th>{decisionChoices && <th scope="col">Alternative</th>}</tr></thead>
        <tbody>{mapping.inputs.map((item, i) => {
          const title = resolve(item.label) || item.input?.cell || 'Decision variable ' + (i + 1);
          return <tr key={i}>
            {cell('decisions', i, 0, 'Decision label for ' + title, item.label, field('inputs', i, 'label'),
              { scope: 'row', type: 'label', show: resolve(item.label) || '—', pairing: pair('decisions', i, 1, 'inputs', i, 'label', replaceInput('inputs', i)),
                actions: icon('minus', 'Remove decision variable ' + title, () => change(removeInputs(mapping, 'inputs', [i]))) })}
            {cell('decisions', i, 1, 'Decision input for ' + title, item.input, replaceInput('inputs', i),
            { type: 'decision', required: true, inputTarget: { group: 'inputs', index: i }, context: resolve(item.label) || 'Decision input ' + (i + 1),
              pairing: pair('decisions', i, 0, 'inputs', i, 'label', field('inputs', i, 'label')) })}
            {decisionChoices && <td>{decisionChoices[keyOf(item.input)]?.min != null && decisionChoices[keyOf(item.input)]?.max != null
              ? <DecisionChoice key={keyOf(item.input)} title={title} decision={decisionChoices[keyOf(item.input)]}
                disabled={Boolean(adding || preview || focus.length)} save={(value) => setDecisionChoice(keyOf(item.input), value)}/>
              : <small>Set range in De-risking</small>}</td>}</tr>;
        })}</tbody>
      </table></div>
      {addRows('inputs')}
    </details>
    <details open><summary>Objectives &amp; Outputs</summary>
      <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label="Objectives and Outputs">
        <thead><tr><th scope="col">Output label</th><th scope="col">Output Cell</th><th scope="col" className="objective-column" data-tooltip="Select the economic outcome that matters most to your decision.">Primary</th></tr></thead>
        <tbody>{measure.map((item, i) => {
          const title = resolve(item.label) || '—';
          if (item.removed) return null;
          return <tr key={i}>{cell('outputs', i, 0, 'Output label ' + (i + 1), item.label,
            changeMeasure(i, (output, label) => ({ ...output, label })), { scope: 'row', type: 'label', show: title,
              pairing: pair('outputs', i, 1, 'outputs', i, 'label', mapOutput(i)) })}
          {cell('outputs', i, 1, 'Map output cell', item.cells[0], mapOutput(i), { context: resolve(item.label) || 'Output row ' + (i + 1), pairing: pair('outputs', i, 0, 'outputs', i, 'output',
            changeMeasure(i, (output, label) => ({ ...output, label }))) })}
          <td><div className="mapping-slot objective-controls"><label className="objective-radio"><input type="radio" name="primary-output" aria-label={'Make ' + title + ' primary'}
            checked={singlePrimary >= 0 ? i === singlePrimary : i === 0 && primaryChosen} disabled={Boolean(adding || preview || singlePrimary === i || !item.cells[0])} onChange={() => change(i === 0
              ? { ...mapping, primaryChosen: true } : promoteObjective(mapping, i - 1))}/></label>
            {icon('minus', 'Remove output ' + title, () => change(i === 0
              ? { ...mapping, objective: { label: null, cells: [], removed: true }, primaryChosen: false }
              : remove('secondary', i - 1)(mapping)))}
          </div></td></tr>;
        })}</tbody>
      </table></div>
      {addRows('outputs')}
      <label className="configuration-direction">Objective direction
        <select aria-label="Objective direction" value={mapping.direction} disabled={Boolean(adding || preview)}
          onChange={(event) => change({ ...mapping, direction: event.target.value })}>
          <option value="max">Maximize</option><option value="min">Minimize</option>
        </select>
      </label>
    </details>
    <div className="configuration-confirm">
      <span role="status">{project.confirmed ? 'Configuration confirmed' : incomplete || 'Configuration requires review'}</span>
      <IconAction data-independent-control icon="check" label="Confirm Configuration" data-confirmed={project.confirmed} disabled={!canCalculate || Boolean(preview)}
        onClick={confirm}/>
    </div>
    </div>
  </section>;
}
