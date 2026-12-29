import React, { useRef } from 'react';
import { inRectangle } from './grid-selection.js';
import { formatExcelValue } from './excel-display.js';

export const columnName = index => index <= 26 ? String.fromCharCode(64 + index)
  : columnName(Math.floor((index - 1) / 26)) + columnName((index - 1) % 26 + 1);

export default function WorksheetGrid({ sheet, widths, worksheetZoom, setColumnWidth, sheetDrag,
  highlighted, optimized, roles, selectedPoints, selected, selection, choose, edit, setEdit, applyEdit, setError, correcting, mapping, isEditable }) {
  const columnDrag = useRef(null);
  const inlineCandidate = useRef(null);
  const { name: sheetName, rowCount, colCount } = sheet;
  const keyOf = ref => ref.sheet + '!' + ref.cell;
  const selectionKeys = new Set(selection.map(keyOf));
  const inspect = ref => sheet.cells[ref.cell];
  const resolve = ref => inspect(ref)?.value;
  return (
          <div className="sheet-scroll" role="region" aria-label="Worksheet cells" tabIndex={0}
            data-dragging={Boolean(sheetDrag.extension)} {...sheetDrag.handlers}>
            <table className="sheet-grid" style={{ width: widths.reduce((sum, width) => sum + width, 46), minWidth: 0, zoom: worksheetZoom / 100 }}>
              <colgroup><col style={{ width: 46 }}/>{widths.map((width, i) => <col key={i} style={{ width }}/>)}</colgroup>
              <thead><tr><th>Row</th>{widths.map((width, i) => <th scope="col" key={i}>{columnName(i + 1)}
                <span className="column-resize" role="separator" tabIndex={0} aria-orientation="vertical"
                  aria-label={'Resize column ' + columnName(i + 1)} aria-valuemin={28} aria-valuemax={1200} aria-valuenow={width}
                  data-tooltip={'Resize column '+columnName(i+1)+'. Use Left or Right arrow, or drag.'}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.preventDefault(); event.stopPropagation();
                    columnDrag.current = { x: event.clientX, width }; event.currentTarget.setPointerCapture(event.pointerId);
                  }} onPointerMove={(event) => {
                    if (columnDrag.current && event.currentTarget.hasPointerCapture(event.pointerId))
                      setColumnWidth(i, columnDrag.current.width + (event.clientX - columnDrag.current.x) / (worksheetZoom / 100));
                  }} onLostPointerCapture={() => { columnDrag.current = null; }} onKeyDown={(event) => {
                    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                    event.preventDefault(); setColumnWidth(i, width + (event.key === 'ArrowLeft' ? -8 : 8));
                  }}/></th>)}</tr></thead>
              <tbody>{Array.from({ length: rowCount }, (_, row) => <tr key={row}><th scope="row">{row + 1}</th>
                {Array.from({ length: colCount }, (_, col) => {
                  const cell = columnName(col + 1) + (row + 1), ref = { sheet: sheetName, cell };
                  const resolvedValue = resolve(ref);
                  const cellRoles = roles.get(JSON.stringify([sheetName,cell])) ?? [];
                  const value = formatExcelValue(resolvedValue, sheet.cells[cell]?.format);
                  const activeEdit = Boolean(edit && keyOf(edit.ref) === keyOf(ref));
                  const inline = activeEdit && edit.inline;
                  const beginEdit = () => {
                    if (!correcting || !isEditable(cell) || mapping || edit || selection.length !== 1 ||
                        !selectionKeys.has(keyOf(ref))) return;
                    const source = inspect(ref);
                    const value = source?.formula === undefined ? String(source?.value ?? '') : '=' + source.formula.replace(/^=/, '');
                    setEdit({ ref, value, initial: value, inline: true });
                    setError('');
                  };
                  const range = inRectangle(...selectedPoints, sheetName, row + 1, col + 1);
                  return <td key={col} aria-label={cell + (value ? ' ' + value : '')} data-cell={cell} data-model-role={cellRoles[0]} data-optimized-decision={optimized && cellRoles.includes('decision') || undefined} title={sheet.cells[cell]?.recalculationError || (cellRoles.length ? cellRoles.join(', ') : undefined)} data-linked={highlighted.has(cell) || undefined}
                    data-text={typeof resolvedValue === 'string' ? '' : undefined}
                    data-worksheet-edit={activeEdit || undefined}
                    data-sheet-row={row + 1} data-sheet-col={col + 1} data-range={range ?? undefined}
                    tabIndex={selected?.sheet === sheetName ? selected.cell === cell ? 0 : -1 : cell === 'A1' ? 0 : -1}
                    aria-selected={selectionKeys.has(keyOf(ref))} onClick={(event) => {
                      if (event.detail === 1) inlineCandidate.current = !mapping ? keyOf(ref) : null;
                      choose(row + 1, col + 1, event);
                    }}
                    onDoubleClick={(event) => {
                      if (event.shiftKey || event.ctrlKey || event.metaKey || inlineCandidate.current !== keyOf(ref) ||
                          !correcting) return;
                      beginEdit();
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'F2') { event.preventDefault(); beginEdit(); return; }
                      if (['Enter', ' '].includes(event.key)) { event.preventDefault(); choose(row + 1, col + 1, event); return; }
                      const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
                      if (!step) return;
                      const r = row + 1 + step[0], c = col + 1 + step[1];
                      if (r < 1 || r > rowCount || c < 1 || c > colCount) return;
                      event.preventDefault();
                      choose(r, c, event);
                      event.currentTarget.closest('table').querySelector('[data-cell="' + columnName(c) + r + '"]')?.focus();
                    }}>{inline ? <input className="worksheet-inline-edit" aria-label={'Edit ' + cell}
                      aria-describedby="worksheet-edit-state worksheet-edit-error" autoFocus value={edit.value}
                      onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}
                      onDoubleClick={event => event.stopPropagation()}
                      onChange={event => { setEdit({ ...edit, value: event.target.value }); setError(''); }}
                      onKeyDown={event => {
                        event.stopPropagation();
                        if (event.key === 'Enter') { if (!applyEdit(event)) return; }
                        else if (event.key === 'Escape') { event.preventDefault(); setEdit(null); setError(''); }
                        else return;
                        event.currentTarget.closest('td').focus();
                      }}/> : value}</td>;
                })}</tr>)}</tbody>
            </table>
          </div>
  );
}
