import React, { useLayoutEffect, useRef, useState } from 'react';
import { advisorRequestBody, formatAdvisorText } from './advisor-display.js';
import { questions } from './insights.js';
import IconAction from './IconAction.jsx';
import { businessContextLimit, managementActionsLimit } from './project.js';

const hostedAlpha = import.meta.env.MODE === 'scenario-alpha-live';
const canGenerate = import.meta.env.DEV || hostedAlpha;
export function DiscoverInsights({ insights, prompts = questions }) {
  return prompts.map((question, index) => <div className="advisor-question" key={question}>
    <h3>{question}</h3>
    {insights.findings[index].map(({ text, exact }) => <p key={text} tabIndex={exact ? 0 : undefined}
      data-tooltip={exact}>{text}</p>)}
  </div>);
}

export function ManagementPerspective({ insights, businessContext, onBusinessContext, managementActions, onManagementActions, result, setResult }) {
  const contextField = useRef(null);
  useLayoutEffect(() => {
    const field = contextField.current;
    const fit = () => {
      if (!field.clientWidth) return;
      field.style.height = 'auto';
      const border = field.offsetHeight - field.clientHeight;
      field.style.height = field.scrollHeight + border + 'px';
    };
    fit();
    let width;
    const observer = new ResizeObserver(([entry]) => {
      const next = entry.contentRect.width;
      if (next === width) return;
      width = next;
      fit();
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [businessContext]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const body = advisorRequestBody(insights, businessContext);
  const outdated = result && result.key !== body;

  async function generate(event) {
    event.preventDefault();
    if (!canGenerate || !body || inFlight.current) return;
    setResult(null);
    setError('');
    inFlight.current = true;
    setPending(true);
    try {
      const signal = AbortSignal.timeout(48000);
      const post = (path, payload) => fetch(path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin', cache: 'no-store', redirect: 'error', body: payload, signal,
      });
      if (hostedAlpha) {
        const session = await post('/api/platform/navigator/session', '{}');
        if (!session.ok) {
          setError('The Advisor could not verify this browser session. You can still use Discover Insights.');
          return;
        }
      }
      const response = await post(hostedAlpha ? '/api/platform/scenario/management-perspective'
        : '/api/scenario/management-perspective', body);
      const data = await response.json().catch(() => null);
      if (!response.ok || typeof data?.narrative !== 'string' || !data.narrative.trim()) {
        setError(data?.error || 'AI is unavailable in this preview. You can retry or continue with Discover Insights.');
        return;
      }
      setResult({ key: body, narrative: data.narrative.trim() });
    } catch {
      setError('AI did not respond. Check the connection and retry.');
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return <>
    <form className="perspective-form" onSubmit={generate}>
      <label className="perspective-context">Strategic objectives or business context (optional)
        <textarea ref={contextField} rows="2" maxLength={businessContextLimit} value={businessContext}
          onChange={(event) => onBusinessContext(event.target.value)}/>
      </label>
      <IconAction type="submit" icon={pending ? 'loading' : 'sparkle'} label="Generate AI Advice"
        aria-busy={pending} disabled={!canGenerate || !body || pending}/>
    </form>
    {!canGenerate && <p className="note">AI advice is unavailable in this release candidate.</p>}
    {pending && <span className="sr-only" role="status">Generating AI advice…</span>}
    {error && <p role="alert" className="configuration-error">{error}</p>}
    <div aria-live="polite" aria-busy={pending}>
      {outdated && <p className="note">This perspective reflects earlier inputs. Generate again to update it.</p>}
      {result && <div className="perspective-narrative">{formatAdvisorText(result.narrative).split(/\n\s*\n/).map((paragraph, i) => <p key={i}>{paragraph}</p>)}</div>}
    </div>
    <ManagementActions value={managementActions} onChange={onManagementActions}/>
  </>;
}

export function ManagementActions({ value, onChange }) {
  return <label className="management-actions">Your Management Actions
      <textarea rows="3" maxLength={managementActionsLimit} value={value}
        placeholder="What will you do, monitor, and adjust as conditions evolve?"
        onChange={(event) => onChange(event.target.value)}/>
</label>;
}
