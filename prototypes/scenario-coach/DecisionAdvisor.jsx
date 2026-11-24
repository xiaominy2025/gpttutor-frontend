import React, { useRef, useState } from 'react';
import { questions } from './insights.js';
import IconAction from './IconAction.jsx';
import { managementActionsLimit } from './project.js';

const emphasis = /\b(?:downside(?: in [^,.]+?)? is [^,.]+|about [\d.]+ times the additional upside|[^.]+ is the most influential uncertainty|Break-even [^,]+|improves the least favorable outcome by [^,.]+?)(?= and | across |,|\.|$)/i;

export function DiscoverInsights({ insights }) {
  return questions.map((question, index) => <div className="advisor-question" key={question}>
    <h3>{question}</h3>
    {insights.findings[index].map(({ text, exact }) => {
      const match = emphasis.exec(text);
      return <p key={text} title={exact}>{match ? <>
        {text.slice(0, match.index)}<strong>{match[0]}</strong>{text.slice(match.index + match[0].length)}
      </> : text}</p>;
    })}
  </div>);
}

export function ManagementPerspective({ facts, managementActions, onManagementActions }) {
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
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(48000),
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
    <form className="perspective-form" onSubmit={generate}>
      <label className="perspective-context">Strategic objectives or business context (optional)
        <textarea rows="2" maxLength={600} value={businessContext} onChange={(event) => setBusinessContext(event.target.value)}/>
      </label>
      <IconAction type="submit" icon={pending ? 'loading' : 'sparkle'} label="Generate AI Advice"
        aria-busy={pending} disabled={!facts || pending}/>
    </form>
    {pending && <span className="sr-only" role="status">Generating AI advice…</span>}
    {error && <p role="alert" className="configuration-error">{error}</p>}
    <div aria-live="polite" aria-busy={pending}>
      {outdated && <p className="note">This perspective reflects earlier inputs. Generate again to update it.</p>}
      {result && <div className="perspective-narrative">{result.narrative.split(/\n\s*\n/).map((paragraph, i) => <p key={i}>{paragraph}</p>)}</div>}
    </div>
    <label className="management-actions">Your Management Actions
      <textarea rows="3" maxLength={managementActionsLimit} value={managementActions}
        placeholder="What will you do, monitor, and adjust as conditions evolve?"
        onChange={(event) => onManagementActions(event.target.value)}/>
    </label>
  </>;
}
