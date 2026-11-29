import React from 'react';

export function PanelHeading({ title, id, open, toggle, disabled, children }) {
  return <div className="workspace-panel-header">
    <h2><button type="button" className="panel-toggle" aria-expanded={Boolean(open)} aria-controls={id}
      data-tooltip={(open ? 'Collapse ' : 'Expand ')+title} disabled={disabled} onClick={toggle}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg>{title}
    </button></h2>{children}
  </div>;
}
