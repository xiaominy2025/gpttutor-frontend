import React from 'react';

export default function SensitivityRanking({ scores, labels }) {
  const rows = scores.map((score, i) => ({ score, label: labels[i], i }))
    .sort((a, b) => Math.abs(b.score ?? -0) - Math.abs(a.score ?? -0));
  return <section aria-labelledby="sensitivity-heading" className="simulation-ranking">
    <h3 id="sensitivity-heading">Sensitivity analysis</h3>
    <p className="note">Spearman rank correlation for the displayed decision. Positive values indicate that higher inputs generally accompany higher outcomes. A near-zero score can miss thresholds, reversals or interactions. Use this ranking to guide investigation.</p>
    <ul>{rows.map(({ label, score, i }) => <li key={i}>
      <span>{label}</span>
      <span className="sensitivity-track" aria-hidden="true">
        {score !== null && <span className={score < 0 ? 'negative' : 'positive'}
          style={{ width: Math.abs(score) * 50 + '%', left: (score < 0 ? 50 + score * 50 : 50) + '%' }}/>}
      </span>
      <output aria-label={label + ' Spearman rank correlation'}>{score === null ? 'Undefined' : score.toFixed(3)}</output>
    </li>)}</ul>
  </section>;
}
