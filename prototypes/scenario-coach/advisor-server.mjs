import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { boundAdvisorInputTokens } from '../forecasting-coach/alpha-advisor-provider.mjs';
import { openEvaluationBudget } from '../forecasting-coach/eval/local-provider.mjs';
import { advisorMessages, outputLimit, promptVersion } from './advisor-prompt.mjs';
import { advisorEvidence, evidenceVersion } from './advisor-evidence.mjs';
import { directionEvidence, directionEvidenceVersion } from './advisor-direction-evidence.mjs';
import { editorialSystem } from './advisor-v069.mjs';
import { advisorContradictions } from './advisor-factual-checks.mjs';
import { evidence692, evidenceVersion692, prompts692 } from './advisor-v0692.mjs';
import { managementPrompt, managementVersion, semanticEvidence, semanticVersion } from './advisor-v0693.mjs';
import { buildAdvisorContext, advisorContextVersion, selectionRulesVersion } from './advisor-context.mjs';
import { focusedPrompt, focusedPromptVersion } from './advisor-v070.mjs';
import { reasoningVersion, editorVersion, reasoningEvidenceVersion, reasoningPrompts, editorPrompts,
  reasoningEvidence, readConsiderations, editingInput } from './advisor-v0691.mjs';

import { buildSensitivityContext, relationshipContradictions, relationshipVersion, sensitivityContextVersion, sensitivityPrompt, sensitivityPromptVersion } from './advisor-v071.mjs';

import { buildTimingContext, timingContradictions, timingContextVersion, timingEvidenceVersion, timingPrompt, timingPromptVersion } from './advisor-v072.mjs';

import { buildMinimalContext, minimalContextVersion, minimalEvidenceVersion } from './advisor-v073.mjs';

const ledgerDirectory = fileURLToPath(new URL('../forecasting-coach/dist/coach-ai-eval/', import.meta.url));
const route = '/api/scenario/management-perspective';
const cookie = 'scenario_local_advisor';
const bodyLimit = 7200;
const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const number = (value) => typeof value === 'number' && Number.isFinite(value);
const label = (value, max = 100) => typeof value === 'string' && value.length <= max;
const optional = (value, validate) => value === undefined || validate(value);
const list = (value, max, item) => Array.isArray(value) && value.length <= max && value.every(item);
const pair = (value) => list(value, 2, number) && value.length === 2;
const shape = (value, fields) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).every((key) => Object.hasOwn(fields, key)) &&
  Object.entries(fields).every(([key, validate]) => validate(value[key]));

export function validAdvisorRequest(value) {
  return shape(value, { businessContext: (text) => label(text, 600),
    selection: (item) => optional(item, (v) => shape(v, {
      sensitivity: (status) => ['ranked', 'no_material_sampled_movement', 'unavailable'].includes(status),
      nextUncertainty: (name) => name === null || label(name),
      alternative: (status) => ['user_selected', 'automatic_screen', 'evaluation_unavailable', 'none'].includes(status),
    })),
    facts: (facts) => shape(facts, {
    objective: label, format: label, direction: (v) => [null, 'min', 'max'].includes(v),
    zeroIsMeaningful: (v) => typeof v === 'boolean', reference: (v) => v === null || label(v),
    outcomes: (v) => list(v, 20, (row) => shape(row, { scenario: label, original: number,
      alternative: (n) => optional(n, number) })) && v.length > 0,
    decision: (v) => list(v, 12, (item) => shape(item, { variable: label, original: number, format: label,
      alternative: (n) => optional(n, number) })),
    sensitivity: (v) => v === null || shape(v, { variable: label, inputFormat: label, range: pair, spread: number,
      nextSpread: (n) => optional(n, number), dominant: (n) => optional(n, (v) => typeof v === 'boolean'), crossings: (n) => list(n, 6, number),
      flat: (n) => n === null || pair(n) }),
    alternative: (v) => v === null || shape(v, { range: pair, spread: (n) => optional(n, number),
      crossings: (n) => optional(n, (x) => list(x, 6, number)) }),
    exposure: (v) => v == null || shape(v, { downside: number, upside: number }),
    exploration: (v) => v == null || shape(v, { variable: label, format: label, original: number, alternative: number,
      improvement: number, bestChange: number, testedWorst: number, testedBest: number }),
  }) });
}

export function validNarrative(value) {
  if (typeof value !== 'string' || value.length > 2400) return false;
  const words = value.trim().split(/\s+/).length;
  return words >= 70 && words <= 300 && !/<\/?(?:script|iframe)\b/i.test(value);
}

async function readBody(request) {
  if (Number(request.headers['content-length']) > bodyLimit) throw Error('Request too large.');
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > bodyLimit) throw Error('Request too large.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function advisorLocalPlugin({
  enabled = process.env.SCENARIO_SHARED_AI === '1',
  variant = process.env.SCENARIO_ADVISOR_REVIEW ?? 'baseline',
  credential = () => process.env.OPENAI_API_KEY,
  openBudget = () => openEvaluationBudget(process.env.COACH_EVAL_LEDGER_DIR || ledgerDirectory, {
    key: credential(), maxCalls: Number(process.env.COACH_EVAL_MAX_CALLS ?? 64),
    maxMicros: Number(process.env.COACH_EVAL_MAX_MICROS ?? 50_000),
    async transport(url, options) {
      const payload = JSON.parse(options.body);
      const response = await fetch(url, options);
      const body = response.ok ? await response.clone().json() : null;
      if (body && body.model !== payload.model) throw Error('Unexpected local Advisor model.');
      return response;
    },
  }),
} = {}) {
  const refined = Object.hasOwn(prompts692, variant);
  const management = variant === 'management';
  const sensitivity = ['sensitivity-editorial', 'sensitivity-management'].includes(variant);
  const timing = variant === 'decision-timing';
  const minimal = variant === 'minimal-editorial';
  const focused = minimal || timing || sensitivity || ['focused-editorial', 'focused-management'].includes(variant);
  const magnitudes = process.env.SCENARIO_CONTEXT_MAGNITUDES === '1';
  if (!focused && !refined && !management && !['baseline', 'editorial', 'two-step'].includes(variant)) throw Error('Unknown local Advisor review configuration.');
  const experimental = variant !== 'baseline';
  const twoStep = variant === 'two-step';
  const reason = Number(process.env.SCENARIO_REVIEW_REASON ?? '1');
  const editor = Number(process.env.SCENARIO_REVIEW_EDITOR ?? '1');
  if (twoStep && (!reasoningPrompts[reason] || !editorPrompts[editor])) throw Error('Unknown two-step prompt selection.');
  const config = {
    promptVersion: timing ? timingPromptVersion : variant === 'sensitivity-management' ? sensitivityPromptVersion : focused ? variant === 'focused-management' ? focusedPromptVersion : 'scenario-management-v069-editorial'
      : management ? managementVersion : refined ? 'scenario-management-v0692-' + variant : twoStep ? reasoningVersion + '-' + reason + '+' + editorVersion + '-' + editor
      : experimental ? 'scenario-management-v069-' + variant : promptVersion,
    evidenceVersion: minimal ? minimalEvidenceVersion : timing ? timingEvidenceVersion : sensitivity ? relationshipVersion : focused ? advisorContextVersion : management ? semanticVersion : refined ? evidenceVersion692 : twoStep ? reasoningEvidenceVersion : experimental ? directionEvidenceVersion : evidenceVersion,
    ...(focused && { contextVersion: minimal ? minimalContextVersion : timing ? timingContextVersion : sensitivity ? sensitivityContextVersion : advisorContextVersion, selectionRulesVersion, magnitudes: timing || sensitivity || magnitudes }),
    architecture: twoStep ? 'two requests' : 'single request',
    model: 'gpt-6-luna', outputLimit, reasoning: 'none', serviceTier: 'default', store: false,
  };
  const session = randomBytes(32).toString('hex');
  let inFlight = false;
  let lastDispatch = 0;
  return {
    name: 'engent-scenario-local-advisor',
    transformIndexHtml: {
      order: 'pre',
      handler: (html, { server }) => server && experimental
        ? html.replace('</title>', ' · Experimental Advisor Review</title>') : html,
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const host = request.headers.host;
        const local = /^127\.0\.0\.1:\d+$/.test(host ?? '') && loopback.has(request.socket.remoteAddress);
        if (request.url !== route) {
          if (local && request.method === 'GET' && request.url === '/' &&
              request.headers.accept?.includes('text/html') && request.headers['sec-fetch-site'] !== 'cross-site') {
            response.setHeader('Set-Cookie', `${cookie}=${session}; HttpOnly; SameSite=Strict; Path=${route}`);
          }
          return next();
        }
        const send = (status, payload) => {
          response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          response.end(JSON.stringify(payload));
        };
        if (!local || request.headers.origin !== 'http://' + host || request.headers['sec-fetch-site'] === 'cross-site' ||
            !request.headers.cookie?.split('; ').includes(cookie + '=' + session)) {
          return send(403, { error: 'Reload the local Scenario Analysis Coach before requesting a perspective.' });
        }
        if (request.method !== 'POST' || !/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) {
          return send(415, { error: 'Send a JSON request from the local Coach.' });
        }
        if (!enabled || !credential()) return send(503, { error: 'Live AI is unavailable in this preview. Ask the local operator to enable the shared integration.' });
        let value;
        try { value = await readBody(request); } catch { return send(400, { error: 'The request could not be read. Shorten the business context and retry.' }); }
        if (!validAdvisorRequest(value)) return send(400, { error: 'The analytical context is incomplete or too large. Review the configuration and retry.' });
        if (focused && !value.selection) return send(400, { error: 'Reload the Advisor and confirm the analysis before generating.' });
        const encode = management ? semanticEvidence : refined ? evidence692
          : twoStep ? reasoningEvidence : experimental ? directionEvidence : advisorEvidence;
        const evidence = focused ? (minimal ? buildMinimalContext : timing ? buildTimingContext : sensitivity ? buildSensitivityContext : buildAdvisorContext)({ facts: value.facts, selection: value.selection }, {
          currentFacts: value.facts, businessContext: value.businessContext, magnitudes,
        }).generationContext : encode(value.facts, value.businessContext);
        const make = (system, payload) => [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(payload) }];
        const messages = make(timing ? timingPrompt : variant === 'sensitivity-management' ? sensitivityPrompt : variant === 'focused-management' ? focusedPrompt : management ? managementPrompt : refined ? prompts692[variant] : twoStep ? reasoningPrompts[reason] : experimental ? editorialSystem
          : advisorMessages(value.facts, value.businessContext)[0].content, evidence);
        if (boundAdvisorInputTokens({ input: messages }) > 4096) {
          return send(413, { error: 'This model sends too much analytical context. Shorten the business context or use a smaller analysis setup.' });
        }
        const configurationFingerprint = createHash('sha256')
          .update(JSON.stringify([config, messages[0], ...(twoStep ? [editorPrompts[editor]] : [])])).digest('hex');
        if (inFlight || Date.now() - lastDispatch < 1500) return send(429, { error: 'Wait for the current request to finish, then retry.' });
        inFlight = true;
        lastDispatch = Date.now();
        let budget;
        try {
          budget = await openBudget();
          const before = budget.snapshot();
          const start = performance.now();
          let narrative = await budget.complete(messages, outputLimit);
          if (twoStep) {
            let considerations = readConsiderations(narrative, evidence, value.facts);
            if (!considerations) {
              narrative = await budget.complete(messages, outputLimit);
              considerations = readConsiderations(narrative, evidence, value.facts);
            }
            if (!considerations) return send(502, { error: 'AI returned considerations that could not be verified. Generate again or use Discover Insights.' });
            const edit = make(editorPrompts[editor], editingInput(considerations, evidence));
            if (boundAdvisorInputTokens({ input: edit }) > 4096) return send(502, { error: 'The AI draft was too large to edit. Generate again or use Discover Insights.' });
            narrative = await budget.complete(edit, outputLimit);
          }
          if (!validNarrative(narrative)) return send(502, { error: 'AI returned an incomplete perspective. You can retry.' });
          if (advisorContradictions(value.facts, narrative, value.businessContext).length ||
              (sensitivity && relationshipContradictions(value.facts, narrative).length) ||
              ((timing || minimal) && timingContradictions(value.facts, narrative).length)) {
            return send(502, { error: 'AI advice contradicted the model results. Generate again or use Discover Insights.' });
          }
          const after = budget.snapshot();
          const promptFingerprint = createHash('sha256')
            .update(JSON.stringify([config.promptVersion, messages[0], config.evidenceVersion, outputLimit,
              ...(twoStep ? [editorPrompts[editor]] : [])])).digest('hex');
          const result = { narrative, ...config, promptFingerprint, configurationFingerprint, usage: {
            milliseconds: Math.round(performance.now() - start), inputTokens: after.inputTokens - before.inputTokens,
            outputTokens: after.outputTokens - before.outputTokens, microUSD: after.spentMicros - before.spentMicros,
          } };
          return send(200, result);
        } catch (error) {
          const message = String(error.message ?? '');
          const limited = /budget reached|EEXIST|rate_limit_exceeded/.test(message);
          const reservation = /outstanding|Reservation retained|Unconfirmed provider/.test(message);
          return send(limited ? 429 : 503, { error: reservation
            ? 'AI generation is paused. Ask the local operator to review the shared evaluation receipt before retrying.'
            : limited ? 'The shared local evaluation is busy or at its usage limit. Retry later.'
              : 'AI is unavailable. Ask the local operator to check the shared integration, then retry.' });
        } finally {
          try { await budget?.close(); } catch { /* A lingering ledger lock prevents further dispatch. */ }
          finally { inFlight = false; }
        }
      });
    },
  };
}
