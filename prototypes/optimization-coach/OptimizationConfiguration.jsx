import React, { useRef, useState } from 'react';
import IconAction from './scenario-ui/IconAction.jsx';
import { PanelHeading } from './scenario-ui/PanelHeading.jsx';
import { useGridDrag } from './scenario-ui/grid-selection.js';
import { reference, span } from './formula.js';

export const groups = [
  { key: 'objective', title: 'Objective', columns: [['label','Label'],['ref','Cell'],['direction','Direction']] },
  { key: 'variables', title: 'Decision Variables', columns: [['label','Label'],['ref','Cell / Range'],['type','Type'],['lower','Min*'],['upper','Max*']] },
  { key: 'constraints', title: 'Constraints', columns: [['label','Label'],['left','Left Side (Model)'],['relation','Operator'],['right','Right Side (Limit)']] },
];
function openChoices(select) {
  try { select?.showPicker?.(); } catch { /* Native keyboard and click interaction remains available. */ }
}

const choices = {
  direction: { maximize: 'Maximize', minimize: 'Minimize' },
  type: { continuous: 'Continuous', integer: 'Integer', binary: 'Binary' },
  relation: { '<=': '≤', '>=': '≥', '=': '=' },
};
export const cellId = ({ key, index, field }) => [key, index, field].join(':');
const sourceFields = ['label','ref','left','right','lower','upper'];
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
  if (key === 'variables') return { label, ref, type: 'continuous', lower: '', upper: '' };
  return { label, left: ref, relation: '<=', right: null };
}

export function MappingPrompt({ editor, sheets, onChange, onConfirm, onCancel, error }) {
  const { field, draft, sheet } = editor;
  return <form className="optimization-prompt" onSubmit={onConfirm}>
    <select aria-label="Mapping worksheet" value={sheet} onChange={event => onChange({ sheet: event.target.value })}>
      {sheets.map(item => <option key={item.name}>{item.name}</option>)}
    </select>
    <input autoFocus aria-label={'Edit ' + field} placeholder="Cell or range" value={draft}
      onChange={event => onChange({ draft: event.target.value })}/>
    <IconAction icon="check" label="Confirm selection" type="submit"/>
    <IconAction icon="close" label="Cancel selection" onClick={onCancel}/>
    {error && <small role="alert" className="configuration-error">{error}</small>}
  </form>;
}

export default function Configuration({ config, sheets, editor, begin, select, selectMany, selected, remove, undo,
  canUndo, pending, run, invalid, primary, children, batch, canBatch, startBatch, finishBatch,
  editError, onChange, onConfirm, onCancel, clearBound }) {
  const [shown, setShown] = useState(true);
  const anchor = useRef(null);
  function selectionBetween(first, last, extend) {
    if (editor?.adding || batch || first.dataset.mappingKey !== last.dataset.mappingKey) return;
    const key = first.dataset.mappingKey;
    const [firstRow, lastRow] = [Number(first.dataset.mappingRow), Number(last.dataset.mappingRow)].sort((a,b) => a-b);
    const [firstCol, lastCol] = [Number(first.dataset.mappingCol), Number(last.dataset.mappingCol)].sort((a,b) => a-b);
    const columns = groups.find(group => group.key === key).columns;
    const targets = config[key].slice(firstRow,lastRow+1).flatMap((row,i) =>
      columns.slice(firstCol,lastCol+1).map(([field]) => ({ key,index:firstRow+i,field,ref:asRef(row,field) })));
    selectMany(targets,extend);
  }
  const drag = useGridDrag('[data-mapping-key]', selectionBetween);
  return <section className="configuration-panel" data-workspace-panel="configuration" {...drag.handlers}>
    <PanelHeading title="Analysis Configuration" id="configuration-content" open={shown} toggle={() => setShown(value => !value)}>
      {shown && <IconAction icon="reset" label="Undo mapping change" disabled={!canUndo || Boolean(editor || batch)} onClick={undo}/>}
    </PanelHeading>
    <div id="configuration-content" hidden={!shown}>
      <p className="note mapping-worksheet">Primary worksheet: {primary}</p>
      {groups.map(({ key, title, columns }) => <details key={key} open>
        <summary>{title}</summary>
        <div className="table-wrap"><table className="mapping-table compact-mapping" aria-label={title}>
          <thead><tr>{columns.map(([field, column]) => <th scope="col" key={field}>{column}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{config[key].map((row, index) => <tr key={index}>
            {columns.map(([field, heading], column) => {
              const target = { key, index, field };
              const id = cellId(target);
              const ref = asRef(row, field);
              const binaryBound = row.type === 'binary' && ['lower','upper'].includes(field);
              const value = field === 'label' ? textAt(sheets, ref) : ref ? showRef(ref, primary) : binaryBound ?
                field === 'lower' ? '0' : '1' : choices[field]?.[row[field]] ?? row[field];
              const active = !editor?.adding && editor && cellId(editor) === id;
              const order = batch?.targets.findIndex(item => item.id === id) ?? -1;
              const problem = active && editError ? editError : invalid?.id === id ? invalid.message : undefined;
              const onEditorKey = event => {
                event.stopPropagation();
                if (event.key === 'Escape') { event.preventDefault(); onCancel(); event.currentTarget.closest('td')?.focus(); }
                if (event.key === 'Enter' && !choices[field]) { event.preventDefault(); onConfirm(event); }
              };
              return <td key={field} className="mapping-entry" tabIndex={0}
                data-mapping-key={key} data-mapping-row={index} data-mapping-col={column}
                title={ref ? refsOf(ref).map(item => item.sheet + '!' + item.range).join(', ') : undefined}
                aria-label={title + ' ' + (index + 1) + ' ' + heading}
                aria-selected={Boolean(active || order >= 0 || selected.includes(id))} data-active-edit={Boolean(active || order >= 0) || undefined} aria-invalid={Boolean(problem)} data-range={(active || selected.includes(id)) ? 'top bottom left right' : undefined}
                onClick={event => {
                  if (event.shiftKey && anchor.current?.isConnected) { selectionBetween(anchor.current,event.currentTarget,false); return; }
                  anchor.current = event.currentTarget;
                  if ((choices[field] || sourceFields.includes(field)) && !binaryBound && !event.ctrlKey && !event.metaKey) begin(target);
                  else select(target, ref, event.shiftKey || event.ctrlKey || event.metaKey);
                }}
                onKeyDown={event => {
                  if (event.target !== event.currentTarget) return;
                  if (['Delete','Backspace'].includes(event.key) && ['lower','upper'].includes(field) && !binaryBound) { event.preventDefault(); clearBound(target); }
                  if (['Enter','F2'].includes(event.key) && !binaryBound) { event.preventDefault(); begin(target); }
                  if (event.key === ' ') { event.preventDefault(); select(target, ref, event.shiftKey || event.ctrlKey || event.metaKey); }
                }}>
                {active ? choices[field] ? <select autoFocus ref={openChoices} aria-label={'Edit ' + field} value={editor.draft}
                  onClick={event => event.stopPropagation()} onKeyDown={onEditorKey}
                  onBlur={onCancel} onChange={event => onChange({ draft: event.target.value }, true)}>
                  {Object.entries(choices[field]).map(([option, label]) => <option key={option} value={option}>{label}</option>)}
                </select> : <>{value === '' || value == null ? '—' : value}
                    {field === 'label' && ref && <small>{showRef(ref, primary)}</small>}</> : <>{value === '' || value == null ? '—' : value}
                    {field === 'label' && ref && <small>{showRef(ref, primary)}</small>}</>}
                {active && ['lower','upper'].includes(field) && row[field] !== '' &&
                  <IconAction icon="close" className="clear-linked-bound" label="Clear optional bound"
                    onClick={event=>{event.stopPropagation();clearBound(target);}}/>}
                {order >= 0 && <small>Mapping {order + 1}</small>}
                {(typeof row[field] === 'number' || ['lower','upper'].includes(field) && typeof row[field] === 'string' && row[field].trim()) && sourceFields.includes(field) && !binaryBound && <small>Legacy constant</small>}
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
            </details>}<IconAction icon="trash" label={'Remove ' + title + ' ' + (index + 1)} disabled={Boolean(editor || batch)} onClick={() => remove(key,index)}/></td>
          </tr>)}</tbody>
        </table></div>
        {editor?.adding && editor.key === key ? children : null}
        {(key !== 'objective' || !config.objective.length) &&
          <IconAction icon="plus" label={{ objective: 'Add objective', variables: 'Add decision variables', constraints: 'Add constraint' }[key]}
            disabled={Boolean(editor)} onClick={() => begin({ key, index: config[key].length, field: key === 'constraints' ? 'left' : 'ref' })}/>}
        {key === 'variables' && config.variables.length > 0 && <p className="note">* Blank bounds are unbounded. Select a bound and press Delete to clear it.</p>}
      </details>)}
      {!editor && !batch && canBatch && <IconAction icon="map" label="Remap selected references" onClick={startBatch}>Remap selected</IconAction>}
      {batch && <div className="configuration-confirm">
        <p className="note" role="status">Select replacements in numbered order. {batch.replacements.length} of {batch.targets.length} selected.</p>
        <IconAction icon="check" label="Commit batch remap" onClick={finishBatch}/>
        <IconAction icon="close" label="Cancel batch remap" onClick={onCancel}/>
        {editError && <small role="alert" className="configuration-error">{editError}</small>}
      </div>}
      {editor && !editor.adding && sourceFields.includes(editor.field) &&
        <p className="note" role="status">Select a replacement in Data &amp; Model. Esc cancels.</p>}
      <div className="configuration-confirm">
        <IconAction icon="play" label="Run Optimization" disabled={pending || Boolean(editor || batch)} onClick={run}/>
      </div>
    </div>
  </section>;
}
