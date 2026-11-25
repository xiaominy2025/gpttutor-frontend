import { randomUUID } from 'node:crypto';
import { advisorMessages, outputLimit } from '../advisor-baseline.mjs';
import { advisorEvidence } from '../advisor-evidence.mjs';
import { advisorContradictions } from '../advisor-factual-checks.mjs';
import { validAdvisorRequest, narrativeShapeViolation } from '../advisor-contract.mjs';

export const scenarioAdvisorRoute = '/api/platform/scenario/management-perspective';
const maxBytes = 7200;
const maxProviderBytes = 24_576;
const model = 'gpt-6-luna';
const send = (status, payload) => Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
const unavailable = () => send(503, { error: 'AI advice is temporarily unavailable. Discover Insights remains available.' });

const reportRejection = (record) => console.warn(JSON.stringify(record));

export function hostedScenarioAdvisor({ origin, admission, provider, reportRejected = reportRejection }) {
  return async (request, trustedViewerIp) => {
    if (new URL(request.url).pathname !== scenarioAdvisorRoute) return send(404, { error: 'Route unavailable.' });
    if (request.method !== 'POST') return send(405, { error: 'POST required.' });
    if (request.headers.get('origin') !== origin || request.headers.get('sec-fetch-site') === 'cross-site') {
      return send(403, { error: 'Use the Scenario Analysis Coach on its approved origin.' });
    }
    if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) {
      return send(415, { error: 'JSON required.' });
    }
    try {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of request.body ?? []) {
        bytes += chunk.length;
        if (bytes > maxBytes) return send(413, { error: 'Analytical summary exceeds the input limit.' });
        chunks.push(chunk);
      }
      let value;
      try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return send(400, { error: 'Invalid analytical summary.' }); }
      if (!validAdvisorRequest(value)) return send(400, { error: 'Invalid analytical summary.' });
      const proof = { origin, cookie: request.headers.get('cookie') ?? '', sourceIp: trustedViewerIp };
      if (await admission.master() !== true) return unavailable();
      if (await admission.verify(proof) !== true) return send(401, { error: 'Refresh the page to renew the session.' });
      const { facts, businessContext } = value;
      const [system] = advisorMessages(facts, businessContext);
      const input = [system, { role: 'user', content: JSON.stringify(advisorEvidence(facts, businessContext)) }];
      const plan = await provider.plan(input, outputLimit);
      if (!Number.isSafeInteger(plan.inputBound) || plan.inputBound <= 0 ||
          plan.body?.model !== model || plan.body.max_output_tokens !== outputLimit) return unavailable();
      if (plan.inputBound > 4096) return send(413, { error: 'Analytical summary exceeds the token limit.' });
      const requestBytes = Buffer.byteLength(JSON.stringify(plan.body), 'utf8');
      if (requestBytes > maxProviderBytes) return send(413, { error: 'Provider request exceeds the size limit.' });
      const id = randomUUID();
      const leaseId = await admission.admit({
        ...proof, requestId: id, model, requestBytes, maxOutputTokens: outputLimit,
      });
      if (leaseId === null) return send(429, { error: 'Shared AI usage limit reached. Try again later.' });
      if (leaseId !== id) return unavailable();
      let dispatch;
      try { dispatch = await provider.prepare(plan); }
      catch { /* No provider request has been sent. */ }
      if (typeof dispatch !== 'function') {
        await admission.settle({ leaseId, notDispatched: true });
        return unavailable();
      }
      if (await admission.dispatch({ leaseId }) !== true) {
        await admission.settle({ leaseId, notDispatched: true });
        return unavailable();
      }
      let generation;
      try { generation = await dispatch(); }
      catch {
        reportRejected({ event: 'scenario_advisor_provider_unconfirmed', requestId: id, reason: 'dispatch_error' });
        await admission.settle({ leaseId, uncertain: true });
        return unavailable();
      }
      const { draft, inputTokens, outputTokens } = generation ?? {};
      if (![inputTokens, outputTokens].every((amount) => Number.isSafeInteger(amount) && amount >= 0)) {
        reportRejected({ event: 'scenario_advisor_provider_unconfirmed', requestId: id, reason: 'invalid_usage' });
        await admission.settle({ leaseId, uncertain: true });
        return unavailable();
      }
      const usage = { input_tokens: inputTokens, output_tokens: outputTokens };
      const completionRequired = admission.completionAcknowledgmentRequired !== false;
      let finished;
      try { finished = await admission.settle({ leaseId, usage }); }
      catch (error) { if (completionRequired) throw error; }
      if (finished !== true) {
        if (completionRequired) return unavailable();
        reportRejected({ event: 'scenario_advisor_finish_unconfirmed', requestId: id, reason: 'completion_ack' });
      }
      if (inputTokens > plan.inputBound || outputTokens > outputLimit) return unavailable();
      const text = typeof draft === 'string' ? draft.trim() : '';
      const shapeRule = text ? narrativeShapeViolation(draft) : 'empty_draft';
      const rules = new Set();
      if (!shapeRule) advisorContradictions(facts, draft, businessContext, rule => rules.add(rule));
      const reason = shapeRule ? (shapeRule === 'empty_draft' ? shapeRule : 'invalid_shape')
        : rules.size ? 'factual_contradiction' : null;
      if (reason) {
        reportRejected({
          event: 'scenario_advisor_reply_rejected', requestId: id, reason,
          rules: shapeRule ? [shapeRule] : [...rules],
          characters: typeof draft === 'string' ? draft.length : 0,
          words: text ? text.split(/\s+/).length : 0, inputTokens, outputTokens,
        });
        return send(502, { error: 'The Advisor reply could not be validated. Use Discover Insights or regenerate.' });
      }
      return send(200, { narrative: draft, requestId: id });
    } catch {
      // Ambiguous dispatch or settlement leaves the shared reservation for reconciliation.
      return unavailable();
    }
  };
}
