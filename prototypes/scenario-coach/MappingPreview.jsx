import React, { useLayoutEffect, useRef } from 'react';
import IconAction from './IconAction.jsx';
import { formatExcelValue } from './excel-display.js';

const gap = 10;
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));

function placePopup(popup, region, rows, batch) {
  const width = popup.offsetWidth;
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  const rowBounds = rows.map((row) => row.getBoundingClientRect());
  const table = region.getBoundingClientRect();
  const top = clamp(Math.min(...rowBounds.map((bounds) => bounds.top)), gap, viewportHeight - gap);
  const bottom = clamp(Math.max(...rowBounds.map((bounds) => bounds.bottom)), gap, viewportHeight - gap);
  const leftRoom = table.left - 2 * gap;
  const rightRoom = viewportWidth - table.right - 2 * gap;
  const below = viewportHeight - bottom - 2 * gap;
  const above = top - 2 * gap;
  const body = popup.querySelector('.mapping-preview-body');
  const chromeHeight = popup.offsetHeight - body.offsetHeight;
  const preferredHeight = Math.min(viewportHeight - 2 * gap, body.scrollHeight + chromeHeight + 2);
  const tableBelow = viewportHeight - table.bottom - 2 * gap;
  const tableAbove = table.top - 2 * gap;
  let x = clamp(table.left, gap, viewportWidth - width - gap);
  let y;
  let height;
  if (rightRoom >= width || leftRoom >= width) {
    x = rightRoom >= width ? table.right + gap : table.left - width - gap;
    height = preferredHeight;
    y = clamp(top, gap, viewportHeight - height - gap);
  } else if (batch && (tableBelow >= preferredHeight || tableAbove >= preferredHeight)) {
    height = preferredHeight;
    y = tableBelow >= height ? table.bottom + gap : table.top - height - gap;
  } else {
    const useBelow = below >= preferredHeight || below >= above;
    height = Math.min(preferredHeight, Math.max(chromeHeight + 24, useBelow ? below : above));
    y = clamp(useBelow ? bottom + gap : top - height - gap, gap, viewportHeight - height - gap);
  }
  popup.style.left = x + 'px';
  popup.style.top = y + 'px';
  popup.style.maxHeight = height + 'px';
}

export default function MappingPreview({ preview, panel, apply, cancel, toggle, resolve, inspect }) {
  const dialog = useRef(null);
  const explicit = preview.stage === 'explicit';
  const suggestions = explicit ? [] : [...preview.variableSuggestions, ...preview.scenarios.suggestions];
  const single = suggestions.length === 1;
  const heading = explicit ? (preview.parameterMapping && !preview.batch ? 'Review parameter assignment' : 'Review batch assignments') : single ? 'Suggested mapping' : 'Suggested mappings';
  const suggestionIds = suggestions.map(({ id }) => id).join(' ');
  const anchorIds = preview.anchorIds;
  useLayoutEffect(() => {
    const popup = dialog.current;
    const root = panel.current;
    const rowsFor = (ids) => ids.map((id) => root.querySelector('[data-mapping-id="' + id + '"]')?.closest('tr')).filter(Boolean);
    const targets = [...new Set(rowsFor([...anchorIds, ...suggestionIds.split(' ').filter(Boolean)]))];
    const anchor = (single ? rowsFor(suggestionIds.split(' '))[0] : null) ?? targets[0] ?? root;
    const table = anchor.closest('.table-wrap') ?? root;
    const rows = preview.batch ? targets : [anchor];
    const bounds = anchor.getBoundingClientRect();
    if (bounds.top < 8 || bounds.bottom > document.documentElement.clientHeight - 8) {
      anchor.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
    const update = () => placePopup(popup, table, rows.length ? rows : [anchor], preview.batch);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    observer.observe(popup.querySelector('.mapping-preview-body'));
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [panel, anchorIds, suggestionIds, single, preview.batch]);

  const formatted = (ref) => formatExcelValue(resolve(ref), inspect(ref)?.format);
  const address = ({ previous, ref }) => <>{previous && <small>From {previous.cell}</small>}{ref.cell}</>;
  const describe = ({ role, context, explicit }) => context || role + ' for ' + explicit.cell;
  const item = suggestions[0];
  return <div ref={dialog} className="mapping-preview" data-suggestions={!explicit} data-single={single} data-parameter={preview.parameterMapping || undefined}
    role="dialog" aria-labelledby="mapping-preview-title">
    <strong id="mapping-preview-title">{heading}</strong>
    <div className="mapping-preview-body">
      {preview.blocked && <p role="alert">{preview.blocked}</p>}
      {single ? <p>{describe(item)} <strong>{item.ref.cell}</strong><span>{formatted(item.ref)}</span></p> :
        <table><thead><tr>{!explicit && <th>Accept</th>}<th>Mapping</th><th>Excel cell</th><th>Value</th></tr></thead>
          <tbody>{explicit ? preview.assignments.map(({ target, ref, issue }) => <tr key={target.id}>
            <td>{target.context || target.title}</td><td>{ref.cell}</td><td>{issue || formatted(ref)}</td>
          </tr>) : suggestions.map((item) => <tr key={item.id}>
            <td><input type="checkbox" aria-label={'Accept ' + item.role.toLowerCase() + ' ' + item.ref.cell +
              (item.context ? ' for ' + item.context : '')} checked={preview.accepted.includes(item.id)}
              onChange={() => toggle(item.id)}/></td>
            <td>{describe(item)}</td><td>{address(item)}</td><td>{formatted(item.ref)}</td>
          </tr>)}</tbody>
        </table>}
    </div>
    <div className="mapping-slot mapping-preview-actions">
      <IconAction icon="check" label={explicit ? 'Apply batch' : single ? 'Accept suggestion' : 'Accept selected suggestions'}
        disabled={preview.blocked} onClick={() => apply(single ? item.id : undefined)}/>
      <IconAction icon="close" label={explicit ? 'Cancel batch' : single ? 'Decline suggestion' : 'Decline all suggestions'} onClick={cancel}/>
    </div>
  </div>;
}
