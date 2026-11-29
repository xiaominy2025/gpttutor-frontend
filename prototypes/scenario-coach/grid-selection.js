import { useEffect, useRef, useState } from 'react';

export function useGridDrag(selector, onRange) {
  const drag = useRef(null);
  const suppress = useRef(false);
  const [extension, setExtension] = useState(null);
  useEffect(() => () => cancelAnimationFrame(drag.current?.frame), []);
  function update(state) {
    if (drag.current !== state) return;
    const { x, y, first } = state;
    const box = state.scroller.getBoundingClientRect();
    const dx = x < box.left + 18 ? -12 : x > box.right - 18 ? 12 : 0;
    const dy = y < box.top + 18 ? -12 : y > box.bottom - 18 ? 12 : 0;
    if (dx || dy) state.scroller.scrollBy(dx, dy);
    const last = document.elementFromPoint(Math.max(box.left + 2, Math.min(box.right - 2, x)),
      Math.max(box.top + 2, Math.min(box.bottom - 2, y)))?.closest(selector);
    if (last && last !== state.last && state.scroller.contains(last)) {
      state.last = last;
      setExtension([first, last]);
    }
    state.frame = requestAnimationFrame(() => update(state));
  }
  const stop = (commit) => {
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    cancelAnimationFrame(state.frame);
    setExtension(null);
    if (commit && state.moved) onRange(state.first, state.last ?? state.first, state.additive);
  };
  return {
    extension,
    handlers: {
      onPointerDown(event) {
        suppress.current = false;
        if (event.button !== 0 || event.shiftKey || event.pointerType === 'touch') return;
        const first = event.target.closest(selector);
        if (!first) return;
        drag.current = { first, additive: event.ctrlKey || event.metaKey, scroller: first.closest('.table-wrap, .sheet-scroll') ?? event.currentTarget,
          startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY };
      },
      onPointerMove(event) {
        const state = drag.current;
        if (!state || !(event.buttons & 1)) return;
        state.x = event.clientX; state.y = event.clientY;
        if (state.moved || Math.hypot(state.x - state.startX, state.y - state.startY) < 4) return;
        state.moved = suppress.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        update(state);
      },
      onPointerUp() { stop(true); },
      onPointerCancel() { stop(false); },
      onClickCapture(event) {
        if (!suppress.current) return;
        suppress.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}

export function inRectangle(first, last, table, row, col) {
  if (!first || !last || first.table !== table || last.table !== table) return null;
  const minRow = Math.min(first.row, last.row), maxRow = Math.max(first.row, last.row);
  const minCol = Math.min(first.col, last.col), maxCol = Math.max(first.col, last.col);
  if (row < minRow || row > maxRow || col < minCol || col > maxCol) return null;
  return [row === minRow && 'top', row === maxRow && 'bottom', col === minCol && 'left', col === maxCol && 'right'].filter(Boolean).join(' ');
}
