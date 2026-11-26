import React, { useState } from 'react';
import { addressOf, keyOf } from '../mapped-analysis.js';
import { formatExcelValue } from '../excel-display.js';
import { confirmDistribution, parameterFields } from './distributions.js';

function DistributionRow({ input, label, reference, format, confirmed, onConfirm }) {
  const [kind, setKind] = useState(confirmed?.kind ?? 'triangular');
  const [draft, setDraft] = useState(() => Object.fromEntries(Object.entries(confirmed?.parameters ?? {}).map(([key, value]) => [key, String(value)])));

  const [error, setError] = useState('');
  const percent = format?.includes('%');
  const address = addressOf(input);
  const rowName = label ? label + ' (' + address + ')' : address;
  function resetConfirmation() {
    onConfirm(null);
    setError('');
  }
  return <tr>
    <th scope="row">{label || input.cell}<small>{address}</small>
      <small>Reference value {formatExcelValue(reference, format)}</small></th>
    <td><form onSubmit={(event) => {
      event.preventDefault();
      try {
        onConfirm(confirmDistribution(kind, draft));
        setError('');
      } catch (failure) {
        onConfirm(null);
        setError(failure.message);
      }
    }}>
      <label>Distribution<select aria-label={'Distribution for ' + rowName} value={kind} onChange={(event) => {
        setKind(event.target.value);
        setDraft({});
        resetConfirmation();
      }}><option value="triangular">Triangular</option><option value="normal">Normal</option></select></label>
      <div className="simulation-parameters">
        {parameterFields[kind].map(([name, title]) => <label key={name}>{title}
          <input type="number" step="any" aria-label={title + ' for ' + rowName} value={draft[name] ?? ''}
            onChange={(event) => {
              setDraft({ ...draft, [name]: event.target.value });
              resetConfirmation();
            }}/>
          {percent && draft[name]?.trim() && Number.isFinite(Number(draft[name])) &&
            <small>{new Intl.NumberFormat('en-US', {style:'percent', maximumFractionDigits:8}).format(Number(draft[name]))}</small>}
        </label>)}
      </div>
      {error && <p className="configuration-error" role="alert">{error}</p>}
      <div className="simulation-confirm">
        <button type="submit" aria-label={'Confirm parameters for ' + rowName} disabled={Boolean(confirmed)}>Confirm parameters</button>
        <span role="status">{confirmed ? 'Confirmed' : 'Needs confirmation'}</span>
      </div>
    </form></td>
  </tr>;
}

export default function DistributionPanel({ mapping, resolve, inspect, confirmed, onConfirm }) {
  return <div className="simulation-distributions" aria-labelledby="distribution-heading">
    <h3 id="distribution-heading">Distribution parameters</h3>
    <p className="note">Enter parameters in workbook units. For percentage cells, enter a decimal. For example, 0.06 = 6%.</p>
    <div className="table-wrap"><table className="mapping-table compact-mapping">
      <thead><tr><th scope="col">Variable</th><th scope="col">Distribution and parameters</th></tr></thead>
      <tbody>{mapping.variables.map(({ input, label }) => <DistributionRow key={keyOf(input)}
        input={input} confirmed={confirmed[keyOf(input)]} onConfirm={(value) => onConfirm(keyOf(input), value)} label={resolve(label)} reference={resolve(input)} format={inspect(input)?.format}/>)}</tbody>
    </table></div>
  </div>;
}
