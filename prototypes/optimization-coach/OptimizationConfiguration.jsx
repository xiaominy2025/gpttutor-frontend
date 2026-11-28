import React, { useState } from 'react';
import IconAction from './scenario-ui/IconAction.jsx';
import { PanelHeading } from './scenario-ui/PanelHeading.jsx';
import { reference, span } from './formula.js';

export const groups = [
  { key: 'objective', title: 'Objective', columns: [['label','Label'],['ref','Cell'],['direction','Direction']] },
  { key: 'variables', title: 'Decision Variables', columns: [['label','Label'],['ref','Cell / Range'],['type','Type'],['lower','Min*'],['upper','Max*']] },
  { key: 'constraints', title: 'Constraints', columns: [['label','Label'],['left','Left Side (Model)'],['relation','Operator'],['right','Right Side (Limit)']] },
];
const choices = {
  direction: { maximize: 'Maximize', minimize: 'Minimize' },
  type: { continuous: 'Continuous', integer: 'Integer', binary: 'Binary' },
  relation: { '<=': '≤', '>=': '≥', '=': '=' },
};
export const cellId = ({ key, index, field }) => [key, index, field].join(':');
const sourceFields = ['label','ref','left','right'];
const asRef = (row, field) => sourceFields.includes(field) && typeof row[field] === 'object' ? row[field] : null;
const textAt = (sheets, ref) => ref && sheets.find(sheet => sheet.name === ref.sheet)?.cells[ref.range]?.value;
export const refsOf = value => Array.isArray(value) ? value : value ? [value] : [];
export const qualified = ref => "'" + ref.sheet.replaceAll("'", "''") + "'!" + ref.range;
const showRef = (value, primary) => refsOf(value).map(ref => ref.sheet === primary ? ref.range : ref.sheet + '!' + ref.range).join(', ') || '—';
export function parseRefs(value, sheet, sheets) {
  const tokens = value.match(/(?:'(?:[^']|'')*'|[^',])+/g) ?? [];
  if (!tokens.length || tokens.join(',').replace(/\s/g, '') !== value.replace(/\s/g, '')) {
    throw Error('Enter cell references separated by commas.');
  }
  return tokens.map(token => {
    const match = token.trim().match(/^(?:(?:'((?:[^']|'')*)'|([^!]+))!)?(\$?[a-z]{1,3}\$?[1-9]\d{0,6}(?::\$?[a-z]{1,3}\$?[1-9]\d{0,6})?)$/i);
    if (!match) throw Error('Enter a valid worksheet cell or contiguous range.');
    const name = match[1]?.replaceAll("''", "'") ?? match[2]?.trim() ?? sheet;
    const tab = sheets.find(item => item.name.toLowerCase() === name.toLowerCase());
    if (!tab) throw Error('Unknown worksheet ' + name + '.');
    const ref = { sheet: tab.name, range: match[3].replaceAll(String.fromCharCode(36),'').toUpperCase() };
    points(ref);
    return ref;
  });
}

export function points(ref) {
  const parts = ref.range.split(':');
  const ends = parts.map(part => reference(part, ref.sheet));
  if (ends.some(end => !end || end.sheet !== ref.sheet) || ends.length > 2) throw Error('Enter a worksheet cell or contiguous range.');
  return ends.length === 1 ? ends : span(...ends);
}

function nearbyLabel(sheets, ref) {
  const [first] = points(ref);
  const row = first.cell.match(/\d+$/)[0];
  const column = first.cell.match(/^[A-Z]+/)[0];
  const cells = sheets.find(sheet => sheet.name === ref.sheet)?.cells ?? {};
  const letters = value => [...value].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0);
  const label = Object.entries(cells).filter(([cell, item]) => cell.endsWith(row) &&
    cell.match(/\d+$/)[0] === row && typeof item.value === 'string' && item.value.trim() &&
    letters(cell.match(/^[A-Z]+/)[0]) < letters(column))
    .sort(([a], [b]) => letters(b.match(/^[A-Z]+/)[0]) - letters(a.match(/^[A-Z]+/)[0]))[0];
  return label ? { sheet: ref.sheet, range: label[0] } : null;
}

export function newMapping(key, sheets, ref) {
  const label = nearbyLabel(sheets, refsOf(ref)[0]);
  if (key === 'objective') return { label, ref, direction: 'maximize' };
  if (key === 'variables') return { label, ref, type: 'continuous', lower: '0', upper: '' };
  return { label, left: ref, relation: '<=', right: null };
}

export function MappingPrompt({ editor, sheets, onChange, onConfirm, onCancel, error }) {
  const { field, draft, sheet } = editor;
  const category = choices[field];
  return <form className="optimization-prompt" onSubmit={onConfirm} onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
  }}>
    {category ? <select autoFocus aria-label={'Edit ' + field} value={draft}
      onChange={event => onChange({ draft: event.target.value }, true)}>
      {Object.entries(category).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      : <>
        {sourceFields.includes(field) && <select aria-label="Mapping worksheet" value={sheet}
          onChange={event => onChange({ sheet: event.target.value })}>
          {sheets.map(item => <option key={item.name}>{item.name}</option>)}
        </select>}
        <input autoFocus aria-label={'Edit ' + field} placeholder={field === 'right' ? 'Value, cell or range' :
          sourceFields.includes(field) ? 'Cell or range' : 'Blank = unbounded'} value={draft}
          onChange={event => onChange({ draft: event.target.value })}/>
      </>}
    <IconAction icon="check" label="Confirm selection" type="submit"/>
    <IconAction icon="close" label="Cancel selection" onClick={onCancel}/>
    {error && <small role="alert" className="configuration-error">{error}</small>}
  </form>;
}

export default function Configuration({ config, sheets, editor, begin, select, selected, remove, undo,
  canUndo, pending, validated, run, invalid, primary, children }) {
  const [shown, setShown] = useState(true);
  return <section className="configuration-panel" data-workspace-panel="configuration">
    <PanelHeading title="Analysis Configuration" id="configuration-content" open={shown} toggle={() => setShown(value => !value)}>
      {shown && <IconAction icon="reset" label="Undo mapping change" disabled={!canUndo || Boolean(editor)} onClick={undo}/>}
    </PanelHeading>
    <div id="configuration-content" hidden={!shown}>
      <p className="note mapping-worksheet">Primary worksheet: {primary}</p>
      {groups.map(({ key, title, columns }) => <details key={key} open>
        <summary>{title}</summary>
        <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label={title}>
          <thead><tr>{columns.map(([field, column]) => <th scope="col" key={field}>{column}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{config[key].map((row, index) => <tr key={index}>
            {columns.map(([field, heading]) => {
              const target = { key, index, field };
              const id = cellId(target);
              const ref = asRef(row, field);
              const binaryBound = row.type === 'binary' && ['lower','upper'].includes(field);
              const value = field === 'label' ? textAt(sheets, ref) : ref ? showRef(ref, primary) : binaryBound ?
                field === 'lower' ? '0' : '1' : choices[field]?.[row[field]] ?? row[field];
              const problem = invalid?.id === id ? invalid.message : undefined;
              return <td key={field} className="mapping-entry" tabIndex={0}
                title={ref ? refsOf(ref).map(item => item.sheet + '!' + item.range).join(', ') : undefined}
                aria-label={title + ' ' + (index + 1) + ' ' + heading}
                aria-selected={selected.includes(id)} aria-invalid={Boolean(problem)} data-range={selected.includes(id) ? 'top bottom left right' : undefined}
                onClick={event => {
                  if (field === 'type' && !event.shiftKey && !event.ctrlKey && !event.metaKey) begin(target);
                  else select(target, ref, event.shiftKey || event.ctrlKey || event.metaKey);
                }}
                onDoubleClick={() => !binaryBound && begin(target)}
                onKeyDown={event => {
                  if (['Enter','F2'].includes(event.key) && !binaryBound) { event.preventDefault(); begin(target); }
                  if (event.key === ' ') { event.preventDefault(); select(target, ref, event.shiftKey || event.ctrlKey || event.metaKey); }
                }}>
                {value === '' || value == null ? '—' : value}
                {field === 'label' && ref && <small>{showRef(ref, primary)}</small>}
                {problem && <small className="configuration-error">{problem}</small>}
              </td>;
            })}
            <td>{key === 'constraints' && <details className="expanded-constraint">
              <summary>{points(row.left).length} expanded</summary>
              <ol>{points(row.left).map(({ cell }, i) => {
                const right = asRef(row, 'right');
                const targets = right ? points(right) : [];
                const limit = right ? targets[targets.length === 1 ? 0 : i] : null;
                return <li key={cell}>{row.left.sheet === primary ? cell : row.left.sheet + '!' + cell} {choices.relation[row.relation]}{' '}
                  {limit ? limit.sheet === primary ? limit.cell : limit.sheet + '!' + limit.cell : right ? 'Unmatched' : row.right ?? 'Missing limit'}</li>;
              })}</ol>
            </details>}<IconAction icon="trash" label={'Remove ' + title + ' ' + (index + 1)} disabled={Boolean(editor)} onClick={() => remove(key,index)}/></td>
          </tr>)}</tbody>
        </table></div>
        {editor?.key === key ? children : null}
        {(key !== 'objective' || !config.objective.length) &&
          <IconAction icon="plus" label={{ objective: 'Add objective', variables: 'Add decision variables', constraints: 'Add constraint' }[key]}
            disabled={Boolean(editor)} onClick={() => begin({ key, index: config[key].length, field: key === 'constraints' ? 'left' : 'ref' })}/>}
        {key === 'variables' && config.variables.length > 0 && <p className="note">* Blank bounds are unbounded.</p>}
      </details>)}
      <div className="configuration-confirm">
        <button type="button" disabled={pending || Boolean(editor)} onClick={() => run(false)}>Validate</button>
        <button type="button" className="primary" disabled={!validated || pending || Boolean(editor)} onClick={() => run(true)}>Optimize</button>
      </div>
    </div>
  </section>;
}
