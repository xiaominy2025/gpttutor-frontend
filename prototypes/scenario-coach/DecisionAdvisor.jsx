import React, { useRef, useState } from 'react';
import { questions } from './insights.js';

export function DiscoverInsights({ insights }) {
  const [expanded, setExpanded] = useState([true, false, false]);
  return questions.map((question, index) => <details className="advisor-question" key={question}
    open={expanded[index]} onToggle={(event) => {
      const open = event.currentTarget.open;
      setExpanded((prior) => prior[index] === open ? prior : prior.map((value, i) => i === index ? open : value));
    }}>
    <summary>{question}</summary>
    {insights.findings[index].map(({ text, exact }) => <p key={text} title={exact}>{text}</p>)}
  </details>);
}

export function ManagementPerspective({ facts }) {
  const [businessContext, setBusinessContext] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const cache = useRef(new Map());
  const body = facts ? JSON.stringify({ facts, businessContext: businessContext.trim() }) : '';
  const outdated = result && result.key !== body;

  async function generate(event) {
    event.preventDefault();
    if (!body || inFlight.current) return;
    setError('');
    if (cache.current.has(body)) {
      setResult(cache.current.get(body));
      return;
    }
    inFlight.current = true;
    setPending(true);
    try {
      const response = await fetch('/api/scenario/management-perspective', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(22000),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || typeof data?.narrative !== 'string' || !data.narrative.trim()) {
        setError(data?.error || 'AI is unavailable in this preview. You can retry or continue with Discover Insights.');
        return;
      }
      const answer = { key: body, narrative: data.narrative.trim() };
      if (cache.current.size >= 12) cache.current.delete(cache.current.keys().next().value);
      cache.current.set(body, answer);
      setResult(answer);
    } catch {
      setError('AI did not respond. Check the local connection and retry.');
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return <>
    <p className="note">Connect analytical insights to strategic and adaptive decision-making.</p>
    <form className="perspective-form" onSubmit={generate}>
      <textarea aria-label="Strategic objectives or additional business context (optional)"
        placeholder="Strategic objectives or additional business context (optional)" rows="3" maxLength={600}
        value={businessContext} onChange={(event) => setBusinessContext(event.target.value)}/>
      <button className="primary perspective-generate" disabled={!facts || pending}>
        {pending ? 'Generating…' : 'Generate Management Perspective'}
      </button>
    </form>
    {error && <p role="alert" className="configuration-error">{error}</p>}
    <div aria-live="polite" aria-busy={pending}>
      {outdated && <p className="note">This perspective reflects earlier inputs. Generate again to update it.</p>}
      {result && <div className="perspective-narrative">{result.narrative.split(/\n\s*\n/).map((paragraph, i) => <p key={i}>{paragraph}</p>)}</div>}
    </div>
  </>;
}
