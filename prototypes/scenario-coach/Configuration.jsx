import React from 'react';
import IconAction from './IconAction.jsx';
import { addAlternative, decisionRows, removeAlternative } from './decision-mapping.js';
import { addressOf, keyOf } from './mapped-analysis.js';

const at = (items, i, change) => items.map((item, index) => index === i ? change(item) : item);
const field = (category, i, property) => (mapping, value) =>
  ({ ...mapping, [category]: at(mapping[category], i, (item) => ({ ...item, [property]: value })) });
const source = (category, i, key) => (mapping, value) =>
  ({ ...mapping, [category]: at(mapping[category], i, (item) => ({ ...item, sources: { ...item.sources, [key]: value } })) });
const remove = (category, i) => (mapping) => ({ ...mapping, [category]: mapping[category].filter((_, index) => i !== index) });

function removeInputs(mapping, category, indexes) {
  const keys = new Set(indexes.map((i) => keyOf(mapping[category][i].input)));
  const related = category === 'variables' ? 'scenarios' : 'alternatives';
  return { ...mapping, [category]: mapping[category].filter((_, i) => !indexes.includes(i)),
    [related]: mapping[related].map((item) => ({ ...item,
      sources: Object.fromEntries(Object.entries(item.sources).filter(([key]) => !keys.has(key))) })) };
}

function replaceInput(category, i) {
  return (mapping, value) => {
    const key = keyOf(mapping[category][i].input), next = keyOf(value);
    if (key === next) return mapping;
    if ([...mapping.variables, ...mapping.inputs].some((item) => keyOf(item.input) === next)) {
      throw Error('This Excel input is already mapped.');
    }
    const related = category === 'variables' ? 'scenarios' : 'alternatives';
    return { ...field(category, i, 'input')(mapping, value),
      [related]: mapping[related].map((item) => ({ ...item,
        sources: Object.fromEntries(Object.entries(item.sources).map(([prior, ref]) => [prior === key ? next : prior, ref])) })) };
  };
}

export default function Configuration({ project, resolve, inspect, editing, toggle, focus, choose, chooseColumn, preview,
  acceptBatch, clear, undo, canUndo, change, confirm, canCalculate, error, pairing, acceptPair, keepPair }) {
  const mapping = project.mapping;
  const registry = new Map();
  const scenarioName = (item, i) => resolve(item.name) || 'Scenario ' + (i + 1);
  const decisionName = (item, i) => resolve(item.name) || 'Decision ' + (i + 1);
  const measure = [mapping.objective, ...mapping.secondary];
  const separated = measure.some(({ paired, cells }) => paired || cells.length > 1);
  const decisions = decisionRows(mapping, resolve);
  const primarySheet = mapping.variables[0]?.input.sheet ?? mapping.inputs[0]?.input.sheet ?? mapping.objective.cells[0]?.sheet;

  function cell(table, row, col, title, ref, patch, { type = 'numeric', required = false, show, pairing, column = false } = {}) {
    const target = { id: table + ':' + row + ':' + col, table, row, col, title, ref, patch, type, required, pairing };
    registry.set(target.id, target);
    const value = resolve(ref);
    const invalid = Boolean(ref && (type === 'label' ? typeof value !== 'string' || !value.trim() :
      !Number.isFinite(value) || (type === 'decision' && inspect(ref)?.formula !== undefined)));
    const status = invalid ? 'Invalid reference' : !ref ? 'Missing mapping' : project.confirmed ? 'Confirmed' : 'Suggested';
    const active = focus.some(({ id }) => id === target.id);
    const text = show ?? ref?.cell ?? '—';
    const label = title + ': ' + text + ' · ' + status;
    const detail = ref ? addressOf(ref) + (Number.isFinite(value) ? ' = ' + value : '') : '';
    const display = <>{text}{show && ref && <small>{ref.cell}</small>}
      {invalid && <small>Invalid reference</small>}</>;
    return editing ? <button type="button" className="mapping-entry" data-status={status} aria-label={label} aria-pressed={active}
      title={[label, detail].filter(Boolean).join(' · ')} onClick={(event) => {
        if (!column) choose(target, event, registry);
        else chooseColumn([...registry.values()].filter((item) => item.table === table && item.col === col && item.row > 0), target);
      }}>{display}{detail && <span className="mapping-tooltip" aria-hidden="true">{detail}</span>}</button>
      : <span className="mapping-entry" data-status={status} title={[label, detail].filter(Boolean).join(' · ')} tabIndex={ref ? 0 : undefined}>
        {display}<span className="sr-only"> · {status}{detail && ' · ' + detail}</span>
        {detail && <span className="mapping-tooltip" aria-hidden="true">{detail}</span>}</span>;
  }
  const icon = (kind, label, action, disabled = false) => editing &&
    <IconAction icon={kind} label={label} onClick={action} disabled={disabled}/>;
  function addInput(category) {
    const type = category === 'variables' ? 'numeric' : 'decision';
    choose({ id: 'add:' + category, title: category === 'variables' ? 'New variable input' : 'New decision input', type, required: true,
      pairing: category === 'variables' ? { i: mapping.variables.length, role: 'variable', patch: field('variables', mapping.variables.length, 'label') } : undefined,
      patch: (prior, input) => {
        if ([...prior.variables, ...prior.inputs].some((item) => keyOf(item.input) === keyOf(input))) throw Error('This Excel input is already mapped.');
        return { ...prior, [category]: [...prior[category], { input, label: null }] };
      } });
  }
  function removeDecision(index) {
    const next = removeAlternative(mapping, index);
    const obsolete = new Set(decisions.filter((row) => row.indices.length > 1).flatMap((row) => row.indices.filter((i) => {
      const key = keyOf(mapping.inputs[i].input);
      return mapping.alternatives[index].sources[key] && !next.alternatives.some((item) => item.sources[key]);
    })));
    change(removeInputs(next, 'inputs', [...obsolete]));
  }
  const changeMeasure = (i, action) => (prior, value) => i === 0
    ? { ...prior, objective: action(prior.objective, value) }
    : { ...prior, secondary: at(prior.secondary, i - 1, (item) => action(item, value)) };
  function outputCell(item, i, slot, col) {
    return cell('outputs', i, col, 'Map output cell', item.cells[slot], changeMeasure(i, (prior, value) => {
      const cells = Array.from({ length: Math.max(prior.cells.length, slot + 1) }, (_, index) => prior.cells[index] ?? null);
      cells[slot] = value;
      return { ...prior, cells };
    }), { short: true });
  }

  return <section className="configuration-panel">
    <div className="configuration-header"><h2>Analysis configuration</h2>
      {editing ? <button onClick={toggle}>Done</button> : <IconAction icon="pencil" label="Edit Mappings" onClick={toggle}/>}
    </div>
    <p className="note" role="status">{project.confirmed ? 'User-confirmed mappings' : 'Suggested mappings · confirm before analysis'}</p>
    {error && <p className="error" role="alert">{error}</p>}
    {editing && <div className="configuration-instructions">
      <p>{focus.length ? focus.length === 1 ? 'Select ' + (focus[0].type === 'label' ? 'an Excel text cell for ' : 'a numeric Excel cell for ') + focus[0].title + '.' :
        'Select an Excel range for the ' + focus.length + ' selected mappings.' : 'Select a mapping or scenario header. Esc cancels selection.'}</p>
      {focus[0]?.heading && <button onClick={() => choose(focus[0].heading)}>Map scenario name</button>}{' '}
      {focus.length === 1 && focus[0].ref && !focus[0].required && <button onClick={clear}>Clear mapping</button>}{' '}
      {canUndo && <IconAction icon="reset" label="Undo mapping change" onClick={undo}/>}
      {pairing && <div className="mapping-preview"><span>Check the suggested label/input pair.</span>{' '}
        {pairing.candidates.map((ref) => <button key={keyOf(ref)} onClick={() => acceptPair(ref)}>{ref.cell}</button>)}{' '}
        <button onClick={keepPair}>Keep current</button></div>}
      {preview && <div className="mapping-preview">
        <strong>Review batch assignments</strong>
        <ul>{preview.map(({ target, ref }) => <li key={target.id}>{target.title} → {addressOf(ref)}</li>)}</ul>
        <button onClick={acceptBatch}>Apply batch</button>
      </div>}
    </div>}
    <details open><summary>Uncertain Variables &amp; Scenarios</summary>
      {primarySheet && <p className="note mapping-worksheet">Worksheet: {primarySheet}</p>}
      <div className="mapping-heading">{icon('plus', 'Add scenario', () => change({ ...mapping,
        scenarios: [...mapping.scenarios, { name: null, sources: {} }] }), mapping.scenarios.length >= 20)}</div>
      <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label="Uncertain Variables and Scenarios">
        <thead><tr><th scope="colgroup" colSpan={2}>Variables</th>
          <th scope="colgroup" colSpan={Math.max(1, mapping.scenarios.length)} className="scenario-divider">Scenarios</th></tr>
        <tr><th scope="col">Label</th><th scope="col">Variable Input</th>{mapping.scenarios.map((item, i) =>
          <th scope="col" className={i === 0 ? 'scenario-divider' : undefined} key={i}><div className="mapping-slot">
            {cell('scenarios', 0, i + 2, 'Scenario name ' + (i + 1), item.name, field('scenarios', i, 'name'), { type: 'label', show: scenarioName(item, i), column: true })}
            {icon('minus', 'Remove scenario ' + scenarioName(item, i), () => change(remove('scenarios', i)(mapping)))}
          </div></th>)}</tr></thead>
        <tbody>{mapping.variables.map((item, i) => {
          const name = resolve(item.label) || item.input.cell;
          const indicator = inspect(item.input)?.formula !== undefined;
          return <tr key={keyOf(item.input)}><th scope="row"><div className="mapping-slot">
            {cell('scenarios', i + 1, 0, 'Label for ' + name, item.label, field('variables', i, 'label'), { type: 'label', show: resolve(item.label) || '—',
              pairing: { i, role: 'label', patch: replaceInput('variables', i) } })}
            {icon('minus', 'Remove variable ' + name, () => change(removeInputs(mapping, 'variables', [i])))}
          </div></th>
          <td>{cell('scenarios', i + 1, 1, 'Variable input for ' + name, item.input, replaceInput('variables', i), { type: 'variable', required: true,
            pairing: { i, role: 'variable', patch: field('variables', i, 'label') } })}</td>
          {mapping.scenarios.map((scenario, j) => {
            const ref = scenario.sources[keyOf(item.input)];
            return <td key={j} className={j === 0 ? 'scenario-divider' : undefined}>{indicator ? 'Calculated' : cell('scenarios', i + 1, j + 2, name + ' for ' + scenarioName(scenario, j),
              ref, source('scenarios', j, keyOf(item.input)), { short: true })}
              {ref && keyOf(ref) === keyOf(item.input) && <span className="mapping-info" tabIndex={0}
                aria-label="This model input also supplies the scenario assumption."
                title="This model input also supplies the scenario assumption.">ⓘ</span>}</td>;
          })}</tr>;
        })}</tbody>
      </table></div>
      {icon('plus', 'Add variable', () => addInput('variables'), mapping.variables.length >= 12)}
    </details>
    <details open><summary>Decisions</summary>
      <div className="mapping-heading">{icon('plus', 'Add alternative', () => change(addAlternative(mapping)), mapping.alternatives.length >= 10)}</div>
      <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label="Decision Variables and Alternatives">
        <thead><tr><th scope="col">Label</th><th scope="col">Decision Variable</th>{mapping.alternatives.map((item, i) =>
          <th scope="col" key={i}><div className="mapping-slot">
            {cell('decisions', 0, i + 2, 'Alternative name ' + (i + 1), item.name, field('alternatives', i, 'name'), { type: 'label', show: decisionName(item, i) })}
            {icon('minus', 'Remove alternative ' + decisionName(item, i), () => removeDecision(i))}
          </div></th>)}</tr></thead>
        <tbody>{decisions.map(({ indices }, i) => {
          const row = indices.map((index) => mapping.inputs[index]);
          const first = row[0], name = resolve(first.label) || first.input.cell;
          return <tr key={keyOf(first.input)}><th scope="row"><div className="mapping-slot">
            {cell('decisions', i + 1, 0, 'Decision label for ' + name, first.label, (prior, label) => ({
              ...prior, inputs: prior.inputs.map((item, index) => indices.includes(index) ? { ...item, label } : item),
            }), { type: 'label', show: resolve(first.label) || '—' })}
            {icon('minus', 'Remove decision variable ' + name, () => change(removeInputs(mapping, 'inputs', indices)))}
          </div></th>
          <td>{row.map((item, j) => <React.Fragment key={keyOf(item.input)}>{cell('decision-inputs', i, j,
            'Decision input for ' + name + (row.length > 1 ? ' (' + item.input.cell + ')' : ''), item.input,
            replaceInput('inputs', indices[j]), { type: 'decision', required: true })}</React.Fragment>)}</td>
          {mapping.alternatives.map((alt, j) => {
            const target = row.find(({ input }) => alt.sources[keyOf(input)]) ?? first;
            const key = keyOf(target.input);
            return <td key={j}>{cell('decisions', i + 1, j + 2, name + ' for ' + decisionName(alt, j),
              alt.sources[key], source('alternatives', j, key), { short: true })}</td>;
          })}</tr>;
        })}</tbody>
      </table></div>
      {icon('plus', 'Add decision variable', () => addInput('inputs'), mapping.inputs.length >= 12)}
    </details>
    <details open><summary>Objectives &amp; Outputs</summary>
      <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label="Objectives and Outputs">
        <thead><tr><th scope="col">Output label</th>{separated && mapping.alternatives.length
          ? mapping.alternatives.map((item, i) => <th scope="col" key={i}>{decisionName(item, i)}</th>)
          : <th scope="col">Output cell</th>}<th scope="col">Role</th></tr></thead>
        <tbody>{measure.map((item, i) => {
          const title = resolve(item.label) || '—';
          return <tr key={i}><th scope="row">{cell('outputs', i, 0, 'Output label ' + (i + 1), item.label,
            changeMeasure(i, (output, label) => ({ ...output, label })), { type: 'label', show: title })}</th>
          {separated && mapping.alternatives.length && (item.paired || item.cells.length > 1)
            ? mapping.alternatives.map((alt, j) => <td key={j}>{outputCell(item, i, alt.slot, j + 1)}</td>)
            : <td colSpan={separated ? Math.max(1, mapping.alternatives.length) : 1}>{outputCell(item, i, 0, 1)}</td>}
          <td><div className="mapping-slot">{i ? 'Secondary' : 'Primary'}
            {i > 0 && icon('minus', 'Remove output ' + title, () => change(remove('secondary', i - 1)(mapping)))}
          </div></td></tr>;
        })}</tbody>
      </table></div>
      {icon('plus', 'Add output', () => change({ ...mapping, secondary: [...mapping.secondary, { label: null, cells: [], paired: separated }] }), mapping.secondary.length >= 5)}
      <label>Preference<select disabled={!editing} value={mapping.direction} onChange={(event) =>
        change({ ...mapping, direction: event.target.value })}><option value="max">Maximize</option><option value="min">Minimize</option>
      </select></label>
    </details>
    {!editing && !project.confirmed && <IconAction icon="play" label="Confirm Suggestions" disabled={!canCalculate || Boolean(pairing)} onClick={confirm}>Confirm Suggestions</IconAction>}
  </section>;
}
