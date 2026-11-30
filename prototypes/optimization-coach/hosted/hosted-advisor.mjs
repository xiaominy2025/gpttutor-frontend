
import { isIP } from 'node:net';
import { advisorInput, advisorOutput, advisorOutputLimit as outputLimit, validateAdvice } from '../advisor-narrative.js';

export const hostedAdvisorRoute = '/api/platform/optimization/management-perspective';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const model = 'gpt-6-luna';
const bodyLimit = 16000;
const unavailable = 'AI advice is temporarily unavailable. Discover Insights remains available.';
const json = (statusCode, body) => ({
  statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  body: JSON.stringify(body),
});
const sendError = (status, error) => json(status, { error });

export function createHostedAdvisor({ apiId, origin, enabled, provider, admissionTransport, environment = 'alpha' }) {
  // The private IAM transport binds the operation to the Optimization role.
  const admit = (operation, fields) => admissionTransport(operation, { ...fields, contractVersion: 2 });
  return async event => {
    const context = event?.requestContext;
    if (event?.version !== '2.0' || context?.apiId !== apiId || context.stage !== '$default' ||
      event.routeKey !== 'POST ' + hostedAdvisorRoute || event.rawPath !== hostedAdvisorRoute ||
      event.rawQueryString || context.http?.method !== 'POST') return sendError(404, 'Route unavailable.');
    if (!enabled()) return sendError(503, unavailable);
    const sourceIp = context.http.sourceIp;
    if (typeof sourceIp !== 'string' || !isIP(sourceIp)) return sendError(503, unavailable);
    const headers = new Headers(event.headers);
    if (headers.get('origin') !== origin || headers.get('sec-fetch-site') === 'cross-site') {
      return sendError(403, 'Use Optimization Coach from its approved origin.');
    }
    if (!/^application\/json(?:;|$)/i.test(headers.get('content-type') ?? '')) {
      return sendError(415, 'JSON required.');
    }
    const raw = event.body ?? '';
    if (typeof raw !== 'string' || raw.length > (event.isBase64Encoded ? bodyLimit * 4 / 3 : bodyLimit)) {
      return sendError(413, 'Analytical summary exceeds the input limit.');
    }
    const body = Buffer.from(raw, event.isBase64Encoded ? 'base64' : 'utf8');
    if (body.length > bodyLimit) return sendError(413, 'Analytical summary exceeds the input limit.');
    let request;
    try { request = JSON.parse(body.toString('utf8')); }
    catch { return sendError(400, 'Invalid analytical summary.'); }
    if (!uuid.test(request?.requestId ?? '') ||
      typeof request.objective !== 'string' || !request.objective.trim() || request.objective.length > 350 ||
      (request.managementObjective !== undefined && (typeof request.managementObjective !== 'string' || request.managementObjective.length > 600)) ||
      !['maximize', 'minimize'].includes(request.direction) ||
      typeof request.evidence?.originalFeasible !== 'boolean' ||
      !Number.isFinite(request.evidence.originalCalculatedObjective) ||
      !Number.isFinite(request.evidence.optimalObjective)) return sendError(400, 'Invalid analytical summary.');
    const cookie = Array.isArray(event.cookies) ? event.cookies.join('; ') : headers.get('cookie') ?? '';
    try {
      const plan = await provider.plan(advisorInput(request), outputLimit);
      if (!Number.isSafeInteger(plan.inputBound) || plan.inputBound < 1 ||
        plan.body.model !== model || plan.body.max_output_tokens !== outputLimit) return sendError(503, unavailable);
      const requestBytes = Buffer.byteLength(JSON.stringify(plan.body));
      if (plan.inputBound > 8192 || requestBytes > 24576) return sendError(413, 'Analytical summary exceeds the input limit.');
      const { requestId } = request;
      const result = await admit('acquire', { origin, cookie, sourceIp, requestId, model, requestBytes, maxOutputTokens: outputLimit });
      if (result.status === 429) return sendError(429, 'AI usage limit reached. Try again later.');
      if ([401, 403].includes(result.status)) return sendError(401, 'Refresh the page to renew the session.');
      const lease = result.body;
      if (result.status !== 200 || lease?.admitted !== true || lease.leaseId !== requestId ||
        lease.coach !== 'optimization' || lease.environment !== environment || lease.noRetry !== true) {
        return sendError(503, unavailable);
      }
      const finish = async outcome => {
        try { await admit('finish', { leaseId: requestId, outcome }); }
        catch { /* Platform retains the bounded lease if completion is unconfirmed. */ }
      };
      let invoke;
      try { invoke = await provider.prepare(plan); }
      catch { /* No provider request has been dispatched. */ }
      if (typeof invoke !== 'function') {
        await finish('not_dispatched');
        return sendError(503, unavailable);
      }
      const dispatch = await admit('dispatch', { leaseId: requestId });
      if (dispatch.status !== 200 || dispatch.body?.allowed !== true || dispatch.body.noRetry !== true) {
        return sendError(503, unavailable);
      }
      let response;
      try { response = await invoke(); }
      catch {
        await finish('uncertain');
        return sendError(503, unavailable);
      }
      await finish('completed');
      let narrative;
      try { narrative = validateAdvice(advisorOutput(response), request, { requireEconomicAnchor: true, repairMissingAnchor: true }); }
      catch (error) {
        const rules = new Set([
          'provider_output', 'invalid_output', 'narrative', 'invalid_marker', 'unreferenced_quantity',
          'original_feasibility', 'original_optimality', 'denied_tested_gain', 'bottleneck_classification',
          'unsupported_bottleneck', 'unsupported_certainty', 'fact_reference', 'repeated_comparison',
          'repeated_opportunity', 'missing_economic_anchor',
        ]);
        console.info(JSON.stringify({
          event: 'optimization_advisor_validation_rejected',
          requestId,
          category: error.category === 'facts' ? 'facts' : 'format',
          rule: rules.has(error.rule) ? error.rule : 'unexpected',
          ...(['currency_scale_or_percent','period_reference','other_number'].includes(error.quantityKind) ?
            { quantityKind:error.quantityKind } : {}),
        }));
      }
      if (!narrative) {
        return sendError(502, 'The advice could not be verified against the optimization results. Discover Insights remains available.');
      }
      return json(200, { sections: narrative });
    } catch {
      return sendError(503, unavailable);
    }
  };
}
