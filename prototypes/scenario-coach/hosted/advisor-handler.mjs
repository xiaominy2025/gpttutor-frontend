import { randomUUID } from 'node:crypto';
import { advisorMessages, outputLimit } from '../advisor-baseline.mjs';
import { advisorEvidence } from '../advisor-evidence.mjs';
import { advisorContradictions } from '../advisor-factual-checks.mjs';
import { validAdvisorRequest, validNarrative } from '../advisor-contract.mjs';

export const scenarioAdvisorRoute = '/api/platform/scenario/management-perspective';
const maxBytes = 7200;
const send = (status, payload) => Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
const unavailable = () => send(503, { error: 'AI advice is temporarily unavailable. Discover Insights remains available.' });

export function hostedScenarioAdvisor({ origin, verifyActor, ledger, provider, masterAllows }) {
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
      const actor = await verifyActor(request, trustedViewerIp);
      if (!actor) return send(401, { error: 'Refresh the page to renew the session.' });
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
      if (await masterAllows() !== true) return unavailable();
      const { facts, businessContext } = value;
      const [system] = advisorMessages(facts, businessContext);
      const input = [system, { role: 'user', content: JSON.stringify(advisorEvidence(facts, businessContext)) }];
      const plan = await provider.plan(input, outputLimit);
      if (!Number.isSafeInteger(plan.inputBound) || plan.inputBound <= 0 ||
          !Number.isSafeInteger(plan.reservation) || plan.reservation <= 0) return unavailable();
      if (plan.inputBound > 4096) return send(413, { error: 'Analytical summary exceeds the token limit.' });
      const id = randomUUID();
      if (await ledger.admit({ id, actor, trustedViewerIp, reservation: plan.reservation, coach: 'scenario' }) !== true) {
        return send(429, { error: 'Shared AI usage limit reached. Try again later.' });
      }
      let dispatch;
      try {
        const prepared = await provider.prepare(plan);
        if (await masterAllows() === true) dispatch = prepared;
      } catch { /* No request has been sent. */ }
      if (typeof dispatch !== 'function') {
        await ledger.settle(id, 0, false);
        return unavailable();
      }
      const generation = await dispatch();
      const { draft, cost, inputTokens, outputTokens } = generation;
      if (![cost, inputTokens, outputTokens].every((amount) => Number.isSafeInteger(amount) && amount >= 0)) return unavailable();
      const exceeded = cost > plan.reservation || inputTokens > plan.inputBound || outputTokens > outputLimit;
      if (await ledger.settle(id, cost, exceeded) !== true || exceeded) return unavailable();
      if (!validNarrative(draft) || advisorContradictions(facts, draft, businessContext).length) {
        return send(502, { error: 'The Advisor reply could not be validated. Use Discover Insights or regenerate.' });
      }
      return send(200, { narrative: draft, requestId: id });
    } catch {
      // Ambiguous dispatch or settlement leaves the shared reservation for reconciliation.
      return unavailable();
    }
  };
}
