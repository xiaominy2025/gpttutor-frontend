import React, { useLayoutEffect, useRef } from 'react';

export function useConfigurationPopup(anchor, kind) {
  const popup = useRef(null);
  useLayoutEffect(() => {
    const node = popup.current;
    if (!node || !anchor) return;
    const place = () => {
      const bounds = anchor.getBoundingClientRect();
      const w = node.offsetWidth, h = node.offsetHeight;
      const gap = 8, vw = document.documentElement.clientWidth, vh = window.innerHeight;
      const clamp = (value, max) => Math.max(gap, Math.min(value, max - gap));
      const below = vh - bounds.bottom, above = bounds.top;
      const beside = kind === 'editor' && bounds.left - w >= gap && bounds.bottom >= 0 && bounds.top < vh;
      const left = beside ? bounds.left - w - gap : bounds.left;
      const top = beside ? bounds.top : below >= h + gap || below >= above
        ? bounds.bottom + gap : bounds.top - h - gap;
      node.style.left = clamp(left, vw - w) + 'px';
      node.style.top = clamp(top, vh - h) + 'px';
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(node);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor, kind]);
  return popup;
}

export function MappingGuidance({ anchor, targets }) {
  const popup = useConfigurationPopup(anchor, 'hint');
  const {type} = targets[0];
  const description = targets.length > 1
    ? targets.length + ' corresponding ' + (type === 'parameter' ? 'parameter ' : '') + 'cells'
    : ({label:'a label cell', variable:'an input cell', decision:'an input cell', parameter:'a parameter cell'}[type] ?? 'an output cell');
  useLayoutEffect(() => {
    const dismiss = event => { if (event.target.closest?.('.sheet-grid, .simulation-distribution-cell, .objective-controls') && popup.current) popup.current.hidden = true; };
    popup.current.hidden = false;
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('focusin', dismiss, true);
    };
  }, [popup, targets]);
  return <div ref={popup} className="workspace-tooltip simulation-mapping-guidance" role="status">Select {description} in Data &amp; Model.</div>;
}
