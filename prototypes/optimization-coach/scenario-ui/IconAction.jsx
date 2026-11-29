import React from 'react';

const paths = {
  close: 'm6 6 12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  check: 'm5 12 4 4L19 6',
  minus: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8 12h8',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7',
  map: 'M12 3v4m0 10v4M3 12h4m10 0h4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
  pencil: 'm4 16 11-11 4 4-11 11H4v-4Zm9-9 4 4',
  upload: 'M12 16V4m-5 5 5-5 5 5M5 16v4h14v-4',
  download: 'M12 4v12m-5-5 5 5 5-5M5 17v3h14v-3',
  folder: 'M3 7h7l2 2h9v10H3Z',
  folderOpen: 'M3 19V6h7l2 2h7v4M3 19l3-7h15l-3 7Z',
  spreadsheet: 'M6 3h8l4 4v14H6Zm8 0v5h4M9 11h6v6H9Zm0 3h6m-3-3v6',
  document: 'M6 3h8l4 4v14H6Zm8 0v5h4M9 12h6m-6 3h6m-6 3h4',
  saveAs: 'M12 3H4v18h16v-8M8 21v-7h6m0-6 5-5 2 2-5 5h-2z',
  save: 'M5 4h12l3 3v13H4V4Zm3 0v6h8V4M8 20v-6h8v6',
  reset: 'M4 11a8 8 0 1 1 2 6M4 4v7h7',
  restoreSize: 'M9 3H3v6m12-6h6v6m0 6v6h-6m-6 0H3v-6M8 8h8v8H8Z',
  play: 'm8 5 11 7-11 7Z',
  sparkle: 'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z',
  loading: 'M20 12a8 8 0 1 1-8-8',
};

export function Glyph({ icon }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[icon]}/></svg>;
}

export default function IconAction({ icon, label, tooltip = label, type = 'button', children, className, ...props }) {
  return <button type={type} className={['scenario-icon-action',children && 'has-label',className].filter(Boolean).join(' ')} aria-label={label} data-tooltip={tooltip} {...props}>
    <Glyph icon={icon}/>{children}
  </button>;
}
