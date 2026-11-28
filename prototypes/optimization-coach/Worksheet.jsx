import React, { useEffect, useRef, useState } from 'react';
import { useGridDrag } from './scenario-ui/grid-selection.js';
import { PanelHeading } from './scenario-ui/PanelHeading.jsx';
import IconAction from './scenario-ui/IconAction.jsx';
import { points as expandPoints } from './OptimizationConfiguration.jsx';
import WorksheetGrid, { columnName } from './scenario-ui/WorksheetGrid.jsx';

const address = ({ row, col }) => columnName(col) + row;
const pointFrom = node => ({ row: Number(node.dataset.sheetRow), col: Number(node.dataset.sheetCol) });
const clampWidth = width => Math.min(1200, Math.max(28, Math.round(width)));

export default function Worksheet({ sheets, mapping, navigation, highlights, onSheetChange, onPick, corrections, onCorrection, onUndo, onDiscard, onConfirm }) {
  const [sheetName, setSheetName] = useState(sheets[0].name);
  const [shown, setShown] = useState(true);
  const [worksheetZoom, setWorksheetZoom] = useState(100);
  const [columnWidths, setColumnWidths] = useState({});
  const [points, setPoints] = useState([]);
  const [edit, setEdit] = useState(null);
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
  const highlighted = new Set(highlights.filter(ref => ref.sheet === sheetName)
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
    if (!extend) setPoints([first, last]);
    const start = address({ row: Math.min(first.row, last.row), col: Math.min(first.col, last.col) });
    const end = address({ row: Math.max(first.row, last.row), col: Math.max(first.col, last.col) });
    if (mapping) onPick({ sheet: sheetName, range: start === end ? start : start + ':' + end }, extend);
  }
  function choose(row, col, event) {
    const next = { row, col };
    chooseRange(event.shiftKey && points.length ? points[0] : next, next, event.ctrlKey || event.metaKey);
  }
  const sheetDrag = useGridDrag('[data-sheet-row][data-sheet-col]', (first, last, extend) =>
    chooseRange(pointFrom(first), pointFrom(last), extend));
  const selectedPoints = (sheetDrag.extension?.map(pointFrom) ?? (mapping ? [] : points)).map(point => ({ ...point, table: sheetName }));
  const selected = points.length ? { sheet: sheetName, cell: address(points.at(-1)) } : undefined;
  const single = selected && address(points[0]) === selected.cell;
  const selection = single ? [selected] : [];
  const item = selected ? sheet.cells[selected.cell] : undefined;
  const correcting = !mapping;
  function applyEdit(event) {
    event.preventDefault();
    if (!edit) return false;
    const value = Number(edit.value);
    const source = sheet.cells[edit.ref.cell];
    if (!edit.value.trim() || !Number.isFinite(value) || source?.formula !== undefined || !Number.isFinite(source?.value)) {
      setError('Choose a numeric input and enter a finite number. Formula cells are read-only.');
      return false;
    }
    if (value !== source.value) onCorrection(edit.ref, value);
    setError('');
    setEdit(null);
    return true;
  }

  return <section data-workspace-panel="model" ref={workspace}>
    <PanelHeading title="Data & Model" id="economic-model-content" open={shown} toggle={() => setShown(value => !value)}>
      {shown && <div className="worksheet-zoom" role="group" aria-label="Worksheet zoom" data-independent-control>
        <IconAction icon="minus" label="Zoom out worksheet" disabled={worksheetZoom === 60} onClick={() => setWorksheetZoom(value => value - 10)}/>
        <output aria-label="Current worksheet zoom">{worksheetZoom}%</output>
        <IconAction icon="plus" label="Zoom in worksheet" disabled={worksheetZoom === 150} onClick={() => setWorksheetZoom(value => value + 10)}/>
      </div>}
    </PanelHeading>
    <div id="economic-model-content" hidden={!shown}>
      <form className="data-model-toolbar" onSubmit={applyEdit}>
        <select aria-label="Worksheet" data-tooltip={sheetName} value={sheetName} onChange={event => {
          if (edit) { setError('Apply the cell edit or press Escape to clear it.'); return; }
          setSheetName(event.target.value);
          onSheetChange(event.target.value);
          setPoints([]);
        }}>
          {sheets.map(({ name }) => <option key={name}>{name}</option>)}
        </select>
        <output aria-label="Selected cell">{selected?.cell ?? '—'}</output>
        <input aria-label="Formula / value" readOnly={!correcting || !single || item?.formula !== undefined || !Number.isFinite(item?.value)}
          value={edit?.value ?? (item?.formula === undefined ? item?.value ?? '' : '=' + item.formula.replace(/^=/, ''))}
          onChange={event => setEdit({ ref: selected, value: event.target.value })}
          onKeyDown={event => { if (event.key === 'Escape') { setEdit(null); setError(''); } }}/>
        <IconAction icon="reset" label="Undo model correction" disabled={!corrections || Boolean(edit)} onClick={onUndo}/>
        {edit && <IconAction icon="check" label="Apply model edit" type="submit"/>}
      </form>
      <WorksheetGrid sheet={sheet} widths={widths} worksheetZoom={worksheetZoom} setColumnWidth={setColumnWidth}
        sheetDrag={sheetDrag} highlighted={highlighted} selectedPoints={selectedPoints} selected={selected} selection={selection} choose={choose}
        edit={edit} setEdit={setEdit} applyEdit={applyEdit} setError={setError} correcting={correcting} mapping={mapping}
        isEditable={cell => Number.isFinite(sheet.cells[cell]?.value) && sheet.cells[cell]?.formula === undefined}/>
      {corrections > 0 && <div className="configuration-confirm model-confirm">
        <button type="button" onClick={onDiscard}>Discard corrections</button>
        <IconAction icon="check" label="Confirm Model Corrections" onClick={onConfirm}/>
      </div>}
      {error && <p role="alert" className="configuration-error">{error}</p>}
    </div>
  </section>;
}
