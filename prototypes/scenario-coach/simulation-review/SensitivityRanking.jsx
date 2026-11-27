import React from 'react';

export default function SensitivityRanking({ scores, labels }) {
  const rows = scores.map((score, i) => ({ score, label: labels[i], i }))
    .sort((a, b) => Math.abs(b.score ?? -0) - Math.abs(a.score ?? -0));
  return <section aria-label="Signed Spearman sensitivity" className="simulation-ranking">
    <span className="mapping-info" tabIndex={0} aria-label="About rank association"
      data-tooltip="Signed Spearman rank association. Near-zero scores can miss reversals and interactions. Association does not establish causation.">ⓘ</span>
    <ul>{rows.map(({ label, score, i }) => <li key={i}>
      <span>{label}</span>
      <span className="sensitivity-track" aria-hidden="true">
        {score !== null && <span className={score < 0 ? 'negative' : 'positive'}
          style={{ width: Math.abs(score) * 50 + '%', left: (score < 0 ? 50 + score * 50 : 50) + '%' }}/>}
      </span>
      <output aria-label={label + ' Spearman rank correlation'}>{score === null ? 'Undefined' : score.toFixed(2)}</output>
    </li>)}</ul>
  </section>;
}
