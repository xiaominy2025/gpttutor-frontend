import React from 'react';
import IconAction from './IconAction.jsx';

// Same worksheet / reference / confirm / cancel form as Optimization's MappingPrompt.
export default function MappingPrompt({ editor, sheets, onChange, onConfirm, onCancel, error }) {
  const { field, draft, sheet } = editor;
  return <form className="configuration-inline-form mapping-add-prompt" onSubmit={onConfirm}
    aria-label={field}>
    <select aria-label="Mapping worksheet" value={sheet} onChange={event => onChange({ sheet: event.target.value })}>
      {sheets.map(item => <option key={item.name}>{item.name}</option>)}
    </select>
    <input autoFocus aria-label={field} placeholder={field} value={draft}
      onChange={event => onChange({ draft: event.target.value })}/>
    <IconAction icon="check" label="Confirm selection" type="submit" disabled={!draft.trim()}/>
    <IconAction icon="close" label="Cancel selection" onClick={onCancel}/>
    {error && <small role="alert" className="configuration-error">{error}</small>}
  </form>;
}
