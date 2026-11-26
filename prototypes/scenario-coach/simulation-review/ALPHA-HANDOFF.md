# Simulation Coach Alpha candidate handoff

Local, provider-free candidate for [Simulation #26](https://github.com/xiaominy2025/gpttutor-frontend/issues/26) and [Homepage/Platform #11](https://github.com/xiaominy2025/gpttutor-frontend/issues/11). Review against the current [Engent Labs Playbook](https://github.com/xiaominy2025/gpttutor-frontend/blob/main/docs/ENGENTLABS_DEVELOPMENT_DEPLOYMENT_PLAYBOOK.md) and the accepted [Scenario quota-only production receipt](https://github.com/xiaominy2025/gpttutor-frontend/blob/b7f86cd/docs/scenario-forecast-production/scenario-quota-production-completion.md).

## Local package

Build from Scenario's prototype directory with `node node_modules/vite/bin/vite.js build --config simulation-review/vite.config.js --base=./`. The files under `dist/simulation-review` form the static application. The entry is `simulation-review.html`. Preserve its relative asset and Worker paths during release preparation. The local release archive contains those files only. The local Advisor preview remains active without a network request. The separate contract module is not an endpoint or a substitute for the platform boundary.

The Coach owns its immutable static artifact and release acceptance. Homepage/Platform owns shared ingress, Guest bootstrap and optional verified sign-in, route registration, quota policy and platform publication. Confirm the Alpha origin and path, the request route, the quota pool owner, the Stage-bound secret lookup and access scope, the per-Coach emergency OFF behavior, and the rollback target before implementation of the hosted binding. No legacy financial accounting, monetary reservation or retry after an uncertain dispatch is proposed.

## Proposed contract

`advisor-contract.js` defines a versioned envelope with an active request identifier, bounded business context, bounded selected evidence and matched comparisons. It checks objective direction, feasible coverage, run limits, target/probability consistency, numeric ranges, unique decision values and signed sensitivity. Workbook bytes, raw trials, credentials and user-authored Management Actions are outside the envelope. Agree a strict body-size cap at the server before parsing, enforce the server-side model/token budgets and keep diagnostics redacted.

Reuse Scenario's Objectives → Analysis → Human Judgment prompt structure and shape check. Material numeric claims use a structured alternative index and exact evidence value. Narrative checks are deliberately conservative and reject explicit numeric, causal, guarantee and optimality language. They are a bounded first check; qualitative contradictions and disguised claims still need review against the established factual safeguards before hosted acceptance. Bind replies to the active request and current evidence, including selected decision, target, coverage, direction and context. Retain local actions and export when the Advisor is unavailable.

The platform binding must preserve exact Origin, trusted ingress identity, signed Guest proof, master AI control, bounded visitor/IP quotas, expiring concurrency leases, one-shot dispatch and replay protection. Follow the accepted private Scenario acquire/dispatch/finish arrangement if Homepage confirms reuse. Keep credential access environment-specific and server-side. Do not clone Forecasting's separate quota allocation by assumption.

## Acceptance requiring owner or platform input

- Confirm the contract dependencies with Homepage, then run provider-free request, response, failure, stale-state and actual-role checks in the designated Alpha environment within a separately authorized milestone.
- Agree the material wording and qualitative guard checks against the two teaching cases before any separately approved bounded live canary.
- Record exact source, static and runtime hashes, release routes, stage bindings and the verified independent rollback/OFF path. Deployment and Production publication are outside Phase 5B.
