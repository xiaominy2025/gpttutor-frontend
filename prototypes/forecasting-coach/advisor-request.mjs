import { randomUUID } from "node:crypto";
import { advisorModelInput, advisorRoute, advisorSessionRoute, maxAdvisorBytes } from "./management-advisor.js";

export const advisorLimits = Object.freeze({ daily: 5, perMinute: 2, ipDaily: 20, globalDaily: 100, concurrent: 2,
  inputTokens: 2048, outputTokens: 512 });

const error = (status, code) => Response.json({ error: { code } }, {
  status, headers: { "Cache-Control": "no-store" }
});

async function readSummary(request) {
  const reader = request.body?.getReader();
  if (!reader) return error(400, "invalid_summary");
  const bytes = new Uint8Array(maxAdvisorBytes);
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.byteLength > bytes.byteLength) {
        await reader.cancel();
        return error(413, "too_large");
      }
      bytes.set(value, length);
      length += value.byteLength;
    }
    return advisorModelInput(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, length))));
  } catch {
    return error(400, "invalid_summary");
  }
}

export function advisorRequestHandler({
  enabled = false, providerBlocked = true, origin, guestSession, masterAllows, admission, provider,
  now = Date.now, available = () => false
} = {}) {
  const configured = typeof origin === "string" && origin.startsWith("https://") && guestSession;
  const unavailable = () => error(503, "unavailable");
  return async (request, { viewerIp } = {}) => {
    const path = new URL(request.url).pathname;
    if (path !== advisorRoute && path !== advisorSessionRoute) return error(404, "route");
    if (request.method !== "POST") return error(405, "method");
    if (!enabled || !configured || !available()) return unavailable();
    if (request.headers.get("origin") !== origin) return error(403, "origin");
    if (request.headers.get("content-type") !== "application/json") return error(415, "media_type");
    try {
      const ip = guestSession.ip(viewerIp);
      if (!ip) return unavailable();
      if (path === advisorSessionRoute) {
        if (await request.text() !== "{}") return error(400, "invalid_summary");
        if (providerBlocked || await masterAllows() !== true) return unavailable();
        const headers = new Headers({ "Cache-Control": "no-store" });
        const cookie = guestSession.issue(request);
        if (cookie) headers.set("Set-Cookie", cookie);
        return Response.json({ ready: true }, { headers });
      }
      const actor = guestSession.actor(request);
      if (!actor) return error(401, "session");
      const input = await readSummary(request);
      if (input instanceof Response) return input;
      if (providerBlocked || await masterAllows() !== true) return unavailable();
      const plan = await provider.plan(input, advisorLimits.outputTokens);
      if (!Number.isSafeInteger(plan.inputBound) || plan.inputBound <= 0) return unavailable();
      if (plan.inputBound > advisorLimits.inputTokens) return error(413, "token_limit");
      const id = randomUUID();
      const time = now();
      if (!await admission.admit({ actor, ip, time, id }, plan)) return error(429, "limit");
      let dispatch;
      try {
        const send = await provider.prepare(plan);
        if (await masterAllows() === true && available()) dispatch = send;
      } catch { /* Nothing was dispatched. */ }
      if (!dispatch) {
        await admission.cancel(id);
        return unavailable();
      }
      // Never retry. An ambiguous dispatch retains the concurrency lease.
      const result = await dispatch();
      const { draft, inputTokens, outputTokens } = result;
      const exceeded = inputTokens > plan.inputBound || outputTokens > advisorLimits.outputTokens;
      const released = await admission.complete(id, result, plan, exceeded);
      if (!released || exceeded) return unavailable();
      if (typeof draft !== "string" || !draft.trim() || draft.length > 2000) return unavailable();
      return Response.json({ version: 1, requestId: id, draft }, {
        headers: { "Cache-Control": "no-store" }
      });
    } catch {
      return unavailable();
    }
  };
}
