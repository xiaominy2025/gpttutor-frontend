import { randomUUID } from 'node:crypto';
import { advisorMessages, outputLimit } from '../advisor-baseline.mjs';
import { advisorEvidence } from '../advisor-evidence.mjs';
import { advisorContradictions } from '../advisor-factual-checks.mjs';
import { validAdvisorRequest, narrativeShapeViolation } from '../advisor-contract.mjs';

export const quotaAdvisorRoute = '/api/platform/scenario/management-perspective';
const model = 'gpt-6-luna';
const send = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const unavailable = () => send(503, { error: 'AI advice is temporarily unavailable. Discover Insights remains available.' });
const reportDiagnostic = record => console.warn(JSON.stringify(record));

export function quotaAdvisor({ origin, admission, provider, report = reportDiagnostic }) {
  return async (request, sourceIp) => {
    if (new URL(request.url).pathname !== quotaAdvisorRoute) return send(404, { error: 'Route unavailable.' });
    if (request.method !== 'POST') return send(405, { error: 'POST required.' });
    if (request.headers.get('origin') !== origin || request.headers.get('sec-fetch-site') === 'cross-site') {
      return send(403, { error: 'Use the Scenario Analysis Coach on its approved origin.' });
    }
    if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) return send(415, { error: 'JSON required.' });
    try {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of request.body ?? []) {
        bytes += chunk.length;
        if (bytes > 7200) return send(413, { error: 'Analytical summary exceeds the input limit.' });
        chunks.push(chunk);
      }
      let value;
      try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return send(400, { error: 'Invalid analytical summary.' }); }
      if (!validAdvisorRequest(value)) return send(400, { error: 'Invalid analytical summary.' });
      const { facts, businessContext } = value;
      const [system] = advisorMessages(facts, businessContext);
      const input = [system, { role: 'user', content: JSON.stringify(advisorEvidence(facts, businessContext)) }];
      const plan = await provider.plan(input, outputLimit);
      if (!Number.isSafeInteger(plan.inputBound) || plan.inputBound <= 0 ||
          plan.body?.model !== model || plan.body.max_output_tokens !== outputLimit) return unavailable();
      if (plan.inputBound > 4096) return send(413, { error: 'Analytical summary exceeds the token limit.' });
      const requestBytes = Buffer.byteLength(JSON.stringify(plan.body), 'utf8');
      if (requestBytes > 24_576) return send(413, { error: 'Provider request exceeds the size limit.' });
      const requestId = randomUUID();
      const { leaseId, denied } = await admission.acquire({
        origin, cookie: request.headers.get('cookie') ?? '', sourceIp, requestId, model, requestBytes, maxOutputTokens: outputLimit,
      });
      if (denied === 429) return send(429, { error: 'AI usage limit reached. Try again later.' });
      if (denied === 401) return send(401, { error: 'Refresh the page to renew the session.' });
      if (leaseId !== requestId) return unavailable();

      async function finish(outcome) {
        try { if (await admission.finish({ leaseId, outcome }) === true) return; }
        catch { /* Platform retains the bounded lease when acknowledgment is unavailable. */ }
        report({ event: 'scenario_advisor_finish_unconfirmed', requestId, reason: 'completion_ack' });
      }

      let invoke;
      try { invoke = await provider.prepare(plan); }
      catch { /* No provider request has been sent. */ }
      if (typeof invoke !== 'function') {
        await finish('not_dispatched');
        return unavailable();
      }
      if (await admission.dispatch({ leaseId }) !== true) return unavailable();
      let result;
      try { result = await invoke(); }
      catch {
        report({ event: 'scenario_advisor_provider_unconfirmed', requestId, reason: 'dispatch_error' });
        await finish('uncertain');
        return unavailable();
      }
      await finish('completed');

      const usage = result?.reportedUsage;
      if (usage !== undefined && (
        ![usage.inputTokens, usage.outputTokens].every(amount => Number.isSafeInteger(amount) && amount >= 0) ||
        usage.inputTokens > plan.inputBound || usage.outputTokens > outputLimit)) return unavailable();
      const draft = result?.draft;
      const text = typeof draft === 'string' ? draft.trim() : '';
      const shape = text ? narrativeShapeViolation(draft) : 'empty_draft';
      const rules = new Set();
      if (!shape) advisorContradictions(facts, draft, businessContext, rule => rules.add(rule));
      if (shape || rules.size) {
        report({ event: 'scenario_advisor_reply_rejected', requestId,
          reason: shape === 'empty_draft' ? shape : shape ? 'invalid_shape' : 'factual_contradiction',
          rules: shape ? [shape] : [...rules], characters: draft?.length ?? 0, words: text ? text.split(/\s+/).length : 0 });
        return send(502, { error: 'The Advisor reply could not be validated. Use Discover Insights or regenerate.' });
      }
      return send(200, { narrative: draft, requestId });
    } catch { return unavailable(); }
  };
}
