import React, { useState } from 'react';

const categories = { variables: 'Uncertain variables', decisions: 'Management decisions',
  objective: 'Primary objective', secondary: 'Secondary outputs', scenarios: 'Scenarios' };
const output = (category) => category === 'objective' || category === 'secondary';

export default function DiscoveryReview({ draft, onChange, selected, worksheet, verify, confirm, cancel }) {
  const [error, setError] = useState('');
  const sheet = worksheet?.name === draft.sheet ? worksheet : null;
  function update(category, index, value) {
    setError('');
    onChange({ ...draft, [category]: draft[category].map((item, i) => i === index ? { ...item, ...value } : item) });
  }
  function add(category) {
    setError('');
    if (category === 'scenarios') {
      let counter = 1;
      while (draft.scenarios.some((item) => item.name === 'Scenario ' + counter)) counter++;
      onChange({ ...draft, scenarios: [...draft.scenarios, { name: 'Scenario ' + counter,
        reason: 'Added during review.', values: Object.fromEntries(draft.variables.map((item) => [item.cell, item.value])) }] });
      return;
    }
    const source = sheet?.cells[selected];
    if (!source || !Number.isFinite(source.value) || Boolean(source.formula) !== output(category)) {
      setError('Select a ' + (output(category) ? 'calculated numerical output' : 'numerical input') + ' on the suggested model sheet.');
      return;
    }
    if (category === 'objective' && draft.objective.length || category === 'secondary') {
      const last = draft[category].at(-1);
      if (last && !last.cells.includes(selected) && last.cells[0].match(/\d+$/)[0] === selected.match(/\d+$/)[0]) {
        update(category, draft[category].length - 1, { cells: [...last.cells, selected], reason: 'Selected during review.' });
        return;
      }
    }
    const duplicate = draft[category].some((item) => item.cell === selected || item.cells?.includes(selected));
    if (duplicate) { setError('This cell is already in the category.'); return; }
    const item = { label: selected, reason: 'Selected during review.', ...(output(category)
      ? { cells: [selected] } : { cell: selected, value: source.value }) };
    onChange({ ...draft, [category]: category === 'objective' ? [item] : [...draft[category], item] });
  }
  function remove(category, index) {
    setError('');
    onChange({ ...draft, [category]: draft[category].filter((_, i) => i !== index) });
  }
  return <section className="control-panel discovery-review">
    <h2>Review Suggested Setup</h2>
    <p>Suggested worksheet: {draft.sheet}. Select cells in the model to add or replace mappings.</p>
    {!verify && <p className="note">Inspection only. Calculation and activation require a validated engine for this workbook.</p>}
    {Object.entries(categories).map(([category, title]) => <details key={category} open>
      <summary>{title}</summary>
      {draft[category].map((item, index) => <div className="discovery-item" key={index}>
        <label>{category === 'scenarios' ? 'Scenario name' : 'Mapping label'}<input value={item.name ?? item.label}
          maxLength={60} onChange={(event) => update(category, index,
            { [category === 'scenarios' ? 'name' : 'label']: event.target.value })}/></label>
        {category !== 'scenarios' && <p className="note">{item.cells?.join(' / ') ?? item.cell} · {item.reason}</p>}
        {category === 'scenarios' && <><p className="note">{item.reason}</p>
          <div className="compact-fields">{draft.variables.map((input) => <label key={input.cell}>{input.label} · {input.cell}
            <input type="number" step="any" value={item.values[input.cell] ?? ''}
              onChange={(event) => update(category, index, { values: { ...item.values, [input.cell]:
                event.target.value === '' ? '' : Number(event.target.value) } })}/></label>)}</div></>}
        {category === 'decisions' && <label>Alternative value<input type="number" step="any" value={item.value}
          onChange={(event) => update(category, index, { value: event.target.value === '' ? '' : Number(event.target.value) })}/></label>}
        <button type="button" onClick={() => remove(category, index)}>Remove {category === 'scenarios' ? item.name : item.cells?.join('/') ?? item.cell}</button>
      </div>)}
      <button type="button" onClick={() => add(category)}>{category === 'scenarios' ? 'Add scenario' : 'Add selected cell'}
        <span className="sr-only"> to {title}</span></button>
    </details>)}
    {error && <p role="alert" className="error">{error}</p>}
    <div className="discovery-actions">
      <button className="primary" disabled={!verify} onClick={confirm}>Use Suggested Setup</button>
      {cancel && <button onClick={cancel}>Cancel mapping edits</button>}
    </div>
  </section>;
}
