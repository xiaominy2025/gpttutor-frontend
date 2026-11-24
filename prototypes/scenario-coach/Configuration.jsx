import React, { useLayoutEffect, useRef } from 'react';
import IconAction from './IconAction.jsx';
import { inRectangle, useGridDrag } from './grid-selection.js';
import { addressOf, keyOf } from './mapped-analysis.js';
import { formatExcelValue } from './excel-display.js';
import { promoteObjective } from './configuration-review.js';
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

export default function Configuration({ project, resolve, inspect, editing, correcting, toggle, focus, choose, chooseColumn, preview,
  applyPreview, toggleSuggestion, cancelPreview, retainAssumption, clear, undo, canUndo, change, confirm, canCalculate, error, review }) {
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
      active ? inRectangle(focus[0], focus.at(-1), table, row, col) : null;
    const text = show ?? ref?.cell ?? '—';
    const label = title + ': ' + text + ' · ' + status;
    const detail = ref ? formatExcelValue(value, inspect(ref)?.format) : '';
    const display = <>{text}{show && ref && <small>{ref.cell}</small>}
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
      data-mapping-id={editing ? target.id : undefined} data-range={range ?? undefined}
      tabIndex={editing || ref ? 0 : undefined} aria-label={label + (ref ? ' · ' + addressOf(ref) : '')}
      aria-selected={editing ? active : undefined} onClick={editing ? select : undefined} onKeyDown={editing ? (event) => {
        if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); select(event); }
      } : undefined}>
      {display}{actions}{detail && <span className="mapping-tooltip" aria-hidden="true">{detail}</span>}
    </Tag>;
  }
  const icon = (kind, label, action, disabled = false) => editing &&
    <IconAction icon={kind} label={label} onClick={action} disabled={disabled || Boolean(preview)}/>;
  function append(category, item, selection) {
    pendingSelection.current = selection;
    change({ ...mapping, [category]: [...mapping[category], item] });
  }
  const changeMeasure = (i, action) => (prior, value) => i === 0
    ? { ...prior, objective: action(prior.objective, value) }
    : { ...prior, secondary: at(prior.secondary, i - 1, (item) => action(item, value)) };
  const mapOutput = (i) => changeMeasure(i, (item, value) => ({ ...item, cells: [value] }));

  const canRetain = focus.length === 1 && focus[0].scenario && review.includes(focus[0].id) && Number.isFinite(resolve(focus[0].ref));
  const previewTable = (caption, rows) => rows.length > 0 && <div className="table-wrap"><table>
    <caption>{caption}</caption><thead><tr><th>Accept</th><th>Mapping</th><th>Suggested cell</th><th>Resolved value</th></tr></thead>
    <tbody>{rows.map(({ id, role, ref, explicit, context, previous }) => <tr key={id}>
      <td><input type="checkbox" aria-label={'Accept ' + role.toLowerCase() + ' ' + ref.cell + (context ? ' for ' + context : '')}
        checked={preview.accepted.includes(id)} onChange={() => toggleSuggestion(id)}/></td>
      <td>{context || explicit.cell}</td><td>{previous && <small>From {previous.cell}</small>}{ref.cell}</td>
      <td>{formatExcelValue(resolve(ref), inspect(ref)?.format)}</td>
    </tr>)}</tbody>
  </table></div>;
  return <section ref={section} className="configuration-panel" data-dragging={Boolean(drag.extension)} data-extending={focus.length > 1} {...drag.handlers}>
    <div className="configuration-header"><h2>Analysis configuration</h2>
      <p className={error ? 'configuration-error' : 'note'} role={error ? 'alert' : 'status'}>{error || (editing ?
        focus.length === 1 ? 'Select ' + (focus[0].type === 'label' ? 'an Excel text cell.' : 'a numeric Excel cell.') :
        focus.length ? 'Select a matching Excel range.' : review.length ? 'Mappings updated. Review the highlighted cells.' : 'Select a configuration cell.' :
        project.confirmed ? '' : review.length ? 'Review highlighted cells before confirming.' : 'Review the suggested configuration')}</p>
      <IconAction icon="reset" label="Undo mapping change" disabled={!editing || !canUndo} onClick={undo}/>
      <IconAction icon="pencil" label="Edit Mappings" aria-pressed={editing} disabled={correcting} onClick={toggle}/>
    </div>
    {editing && (focus[0]?.heading || (focus.length === 1 && focus[0].ref && !focus[0].required) || preview) ? <div className="configuration-instructions">
      {!preview && focus[0]?.heading && <button onClick={() => choose(focus[0].heading)}>Map scenario name</button>}{' '}
      {!preview && focus.length === 1 && focus[0].ref && !focus[0].required && <button onClick={clear}>Clear mapping</button>}{' '}
      {!preview && canRetain && <button onClick={retainAssumption}>Keep current assumption</button>}
      {preview && <div className="mapping-preview" role="dialog" aria-labelledby="mapping-preview-title">
        <strong id="mapping-preview-title">{preview.stage === 'explicit' ? 'Review batch assignments' : 'Suggested related mappings'}</strong>
        {preview.stage === 'explicit' ? <div className="table-wrap"><table><thead><tr>
          <th>Configuration target</th><th>Selected Excel cell</th><th>Resolved value</th></tr></thead><tbody>
          {preview.assignments.map(({ target, ref }) => <tr key={target.id}>
            <td>{target.context || target.title}</td><td>{ref.cell}</td><td>{formatExcelValue(resolve(ref), inspect(ref)?.format)}</td></tr>)}
        </tbody></table></div> : <>
          {previewTable('Related cell mappings', preview.variableSuggestions)}
          {previewTable('Related scenario mappings', preview.scenarios.suggestions)}
        </>}
        <div className="mapping-slot">
          <IconAction icon="check" label={preview.stage === 'explicit' ? 'Apply batch' : 'Accept selected suggestions'} onClick={applyPreview}/>
          <IconAction icon="close" label={preview.stage === 'explicit' ? 'Cancel batch' : 'Decline all suggestions'} onClick={cancelPreview}/>
        </div>
      </div>}
    </div> : null}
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
          title="A model input may also supply a scenario assumption. The Coach supports this relationship automatically."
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
      {icon('plus', 'Add variable', () => append('variables', { input: null, label: null },
        'scenarios:' + (mapping.variables.length + 1) + ':1'), mapping.variables.length >= 12)}
    </details>
    <details open><summary>Decision Variables</summary>
      <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label="Decision Variables">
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
        <thead><tr><th scope="col">Output label</th><th scope="col">Output Cell</th><th scope="col" className="objective-column" title="Select the economic outcome that matters most to your decision.">Primary</th></tr></thead>
        <tbody>{measure.map((item, i) => {
          const title = resolve(item.label) || '—';
          if (item.removed) return null;
          return <tr key={i}>{cell('outputs', i, 0, 'Output label ' + (i + 1), item.label,
            changeMeasure(i, (output, label) => ({ ...output, label })), { scope: 'row', type: 'label', show: title,
              pairing: pair('outputs', i, 1, 'outputs', i, 'label', mapOutput(i)) })}
          {cell('outputs', i, 1, 'Map output cell', item.cells[0], mapOutput(i), { context: resolve(item.label) || 'Output row ' + (i + 1), pairing: pair('outputs', i, 0, 'outputs', i, 'output',
            changeMeasure(i, (output, label) => ({ ...output, label }))) })}
          <td><div className="mapping-slot objective-controls"><label className="objective-radio"><input type="radio" name="primary-output" aria-label={'Make ' + title + ' primary'}
            checked={i === 0 && primaryChosen} disabled={!editing || !item.cells[0]} onChange={() => change(i === 0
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
    <div className="configuration-confirm">
      <span role="status">{project.confirmed ? 'Configuration confirmed' : 'Configuration requires review'}</span>
      <IconAction icon="check" label="Confirm Configuration" data-confirmed={project.confirmed} disabled={!canCalculate || Boolean(preview) || correcting}
        onClick={confirm}/>
    </div>
  </section>;
}
