import React, { useEffect, useRef, useState } from 'react';
import { useGridDrag } from './scenario-ui/grid-selection.js';
import { PanelHeading } from './scenario-ui/PanelHeading.jsx';
import IconAction from './scenario-ui/IconAction.jsx';
import { points as expandPoints } from './OptimizationConfiguration.jsx';
import WorksheetGrid, { columnName } from './scenario-ui/WorksheetGrid.jsx';

const address = ({ row, col }) => columnName(col) + row;
const pointFrom = node => ({ row: Number(node.dataset.sheetRow), col: Number(node.dataset.sheetCol) });
const editable = cell => cell?.formula !== undefined || Number.isFinite(cell?.value);
const clampWidth = width => Math.min(1200, Math.max(28, Math.round(width)));

export default function Worksheet({ edit, setEdit, sheets, readOnly, viewAvailable, onViewChange, mapping, navigation, highlights, roles, onSheetChange, onPick, corrections, onCorrection, onUndo, onDiscard, onConfirm, shown, toggle, resetLayout, layoutChanged }) {
  const [sheetName, setSheetName] = useState(sheets[0].name);
  const [worksheetZoom, setWorksheetZoom] = useState(100);
  const [columnWidths, setColumnWidths] = useState({});
  const [points, setPoints] = useState([]);
  const [scattered, setScattered] = useState([]);
  const [error, setError] = useState('');
  const workspace = useRef(null);
  useEffect(() => {
    if (!navigation) return;
    setSheetName(navigation.sheet);
    const request = requestAnimationFrame(() => {
      const first = navigation.range?.split(':')[0];
      if (first) workspace.current?.querySelector('[data-cell="' + first + '"]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    return () => cancelAnimationFrame(request);
  }, [navigation]);
  useEffect(() => {
    function clear(event) {
      if (event.target.closest?.('[data-layout-control]')) return;
      if (!mapping && !edit && (!workspace.current?.contains(event.target) || event.key === 'Escape')) { setPoints([]); setScattered([]); }
    }
    document.addEventListener('pointerdown',clear); document.addEventListener('keydown',clear);
    return () => { document.removeEventListener('pointerdown',clear); document.removeEventListener('keydown',clear); };
  }, [mapping, edit]);
  const highlighted = new Set([...highlights,...scattered].filter(ref => ref.sheet === sheetName)
    .flatMap(ref => expandPoints(ref).map(item => item.cell)));
  const sheet = sheets.find(item => item.name === sheetName);
  const widths = Array.from({ length: sheet.colCount }, (_, i) => {
    const column = i + 1;
    const declared = sheet.widths?.find(({ first, last }) => first <= column && last >= column);
    return columnWidths[sheetName]?.[i] ?? clampWidth((declared?.width ?? sheet.defaultWidth ?? 8.43) * 7 + 5);
  });
  function setColumnWidth(i, width) {
    setColumnWidths(prior => ({ ...prior, [sheetName]: { ...prior[sheetName], [i]: clampWidth(width) } }));
  }

  function chooseRange(first, last, extend = false) {
    if (edit) return;
    if (!extend) { setPoints([first, last]); setScattered([]); }
    const start = address({ row: Math.min(first.row, last.row), col: Math.min(first.col, last.col) });
    const end = address({ row: Math.max(first.row, last.row), col: Math.max(first.col, last.col) });
    const ref = { sheet: sheetName, range: start === end ? start : start + ':' + end };
    if (mapping) onPick(ref, extend);
    else if (extend) {
      setScattered(current => {
        const present = current.some(item => item.sheet === ref.sheet && item.range === ref.range);
        const initial = !current.length && points.length ? [{
          sheet: sheetName, range: address({ row: Math.min(points[0].row,points[1].row), col: Math.min(points[0].col,points[1].col) }) +
            ':' + address({ row: Math.max(points[0].row,points[1].row), col: Math.max(points[0].col,points[1].col) }),
        }] : [];
        return present ? current.filter(item => item.sheet !== ref.sheet || item.range !== ref.range) : [...initial,...current,ref];
      });
    }
  }
  function choose(row, col, event) {
    const next = { row, col };
    chooseRange(event.shiftKey && points.length ? points[0] : next, next, event.ctrlKey || event.metaKey);
  }
  const sheetDrag = useGridDrag('[data-sheet-row][data-sheet-col]', (first, last, extend) =>
    chooseRange(pointFrom(first), pointFrom(last), extend));
  const selectedPoints = (sheetDrag.extension?.map(pointFrom) ?? (mapping ? [] : points)).map(point => ({ ...point, table: sheetName }));
  const selected = points.length ? { sheet: sheetName, cell: address(points.at(-1)) } : undefined;
  const single = !scattered.length && selected && address(points[0]) === selected.cell;
  const selection = single ? [selected] : [];
  const item = selected ? sheet.cells[selected.cell] : undefined;
  const correcting = !mapping && !readOnly;
  function applyEdit(event) {
    event.preventDefault();
    if (!edit) return false;
    const source = sheet.cells[edit.ref.cell];
    const text = edit.value.trim();
    const correction = text.startsWith('=') ? { formula: text.slice(1) } : { value: Number(text) };
    if (!editable(source) || !text || (correction.formula !== undefined ? !correction.formula.trim() : !Number.isFinite(correction.value))) {
      setError('Enter a finite number or a supported Excel formula beginning with =.');
      return false;
    }
    try {
      if (correction.formula !== source.formula || correction.formula === undefined && correction.value !== source.value) {
        onCorrection(edit.ref, correction);
      }
    } catch (error) { setError(error.message); return false; }
    setError('');
    setEdit(null);
    return true;
  }
  function cancelEdit() {
    setEdit(null);
    setError('');
  }

  return <section data-workspace-panel="model" ref={workspace}>
    <PanelHeading title="Data & Model" id="economic-model-content" open={shown} toggle={toggle}>
      {shown && <div className="worksheet-zoom" role="group" aria-label="Worksheet zoom" data-independent-control>
        <IconAction icon="minus" label="Zoom out worksheet" disabled={worksheetZoom === 60} onClick={() => setWorksheetZoom(value => value - 10)}/>
        <output aria-label="Current worksheet zoom">{worksheetZoom}%</output>
        <IconAction icon="plus" label="Zoom in worksheet" disabled={worksheetZoom === 150} onClick={() => setWorksheetZoom(value => value + 10)}/>
        {resetLayout && <IconAction icon="restoreSize" label="Restore Layout" tooltip="Restore default workspace size and divider" data-layout-control disabled={!layoutChanged} onClick={resetLayout}/>}
      </div>}
    </PanelHeading>
    <div id="economic-model-content" hidden={!shown}>
      {viewAvailable && <div className="view-switch" role="group" aria-label="Economic model view">
        <button type="button" aria-pressed={!readOnly} onClick={() => onViewChange(false)}>Original</button>
        <button type="button" aria-pressed={Boolean(readOnly)} disabled={Boolean(edit || corrections)} onClick={() => onViewChange(true)}>Optimized</button>
      </div>}
      <form className="data-model-toolbar" onSubmit={applyEdit}>
        <select aria-label="Worksheet" data-tooltip={sheetName} value={sheetName} onChange={event => {
          if (edit) { setError('Apply the cell edit or press Escape to clear it.'); return; }
          setSheetName(event.target.value);
          onSheetChange(event.target.value);
          setPoints([]);
          setScattered([]);
        }}>
          {sheets.map(({ name }) => <option key={name}>{name}</option>)}
        </select>
        <output aria-label="Selected cell">{selected?.cell ?? '—'}</output>
        <input aria-label="Formula / value" data-worksheet-edit={Boolean(edit) || undefined} aria-describedby={error ? 'worksheet-edit-error' : edit ? 'worksheet-edit-state' : undefined}
          aria-invalid={error && edit ? true : undefined} readOnly={!correcting || !single || !editable(item)}
          value={edit?.value ?? (item?.formula === undefined ? item?.value ?? '' : '=' + item.formula.replace(/^=/, ''))}
          onChange={event => { setEdit({ ref: selected, value: event.target.value }); setError(''); }}
          onKeyDown={event => {
            if (event.key === 'Enter' && edit) applyEdit(event);
            if (event.key === 'Escape' && edit) { event.preventDefault(); cancelEdit(); }
          }}/>
        <IconAction icon="reset" label="Undo last worksheet correction" disabled={!corrections || Boolean(edit)} onClick={onUndo}/>
        <div className="worksheet-edit-actions" aria-hidden={!edit}>
          <IconAction icon="check" className="worksheet-apply" label="Apply model edit" tooltip="Apply to pending corrections (Enter)" type="submit" disabled={!edit}/>
          <IconAction icon="close" className="worksheet-cancel" label="Cancel model edit" tooltip="Cancel current cell edit (Escape)" onClick={cancelEdit} disabled={!edit}/>
        </div>
      </form>
      {Object.values(sheet.cells).some(item => item.recalculationError) && <p className="note">Cells marked with a dash have unsupported or unavailable recalculation. Hover over a cell for details.</p>}
      <div className="model-legend" aria-label="Worksheet role colors">
        <span data-role="decision">Decision variable</span><span data-role="objective">Objective</span>
        <span data-role="constraint">Constraint / Limit</span>
      </div>
      <WorksheetGrid sheet={sheet} widths={widths} worksheetZoom={worksheetZoom} setColumnWidth={setColumnWidth}
        sheetDrag={sheetDrag} roles={roles} optimized={readOnly} highlighted={highlighted} selectedPoints={selectedPoints} selected={selected} selection={selection} choose={choose}
        edit={edit} setEdit={setEdit} applyEdit={applyEdit} setError={setError} correcting={correcting} mapping={mapping}
        isEditable={cell => editable(sheet.cells[cell])}/>
      {(edit || corrections > 0) && <p className="note" id="worksheet-edit-state" role="status">
        {edit ? 'Apply or press Enter to stage this edit. Press Escape to cancel it.' :
          corrections + (corrections === 1 ? ' pending correction.' : ' pending corrections.') + ' Confirm to update the model, or discard to keep the confirmed values.'}
      </p>}
      {corrections > 0 && <div className="configuration-confirm model-confirm">
        <IconAction icon="close" className="worksheet-cancel" label="Discard all pending corrections" disabled={Boolean(edit)} onClick={() => { setError(''); onDiscard(); }}>Discard</IconAction>
        <IconAction icon="check" className="worksheet-apply" label="Confirm all corrections" disabled={Boolean(edit)} data-next-action onClick={() => { setError(''); onConfirm(); }}>Confirm</IconAction>
      </div>}
      {error && <p id="worksheet-edit-error" role="alert" className="configuration-error">{error}</p>}
    </div>
  </section>;
}
