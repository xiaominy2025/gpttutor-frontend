# Phase 5B.1 local Advisor handoff

This milestone continues from `6c828fa` on `codex/simulation-coach` under [Issue #26](https://github.com/xiaominy2025/gpttutor-frontend/issues/26) and the canonical Engent Labs Playbook v2.3.

## Advisor implementation

The local endpoint uses Scenario's three-paragraph management framework and shape guard, and the Forecasting provider client and model selection already used by Scenario. The Process server and prompt guidance informed separation of evidence, structured replies and user-owned decisions. The integration uses one OpenAI Responses request per interaction, with a 640-token output ceiling, a conservative 8,192-token input bound and no automatic retry. It is disabled by default. The server uses the existing development-process `OPENAI_API_KEY` environment mechanism, loopback and same-origin checks, a strict local session cookie, single concurrency, in-session request ID replay protection and a 12-request ceiling per server session. There is no provider or monetary infrastructure change.

The v2 local request carries the mapped measure and units, original decision, Group 2 expected outcome and central range, target provenance and complementary probabilities, up to sixteen confirmed distributions, up to three ranked economic sensitivity rows and the distinct expected-input reference, and up to six evaluated paired alternatives at the independent Group 3 coverage level. Pending selections are identified and have an empty evaluated list. The browser never submits a workbook or raw simulation samples. Context is limited to 600 characters. Large requests can be rejected by the bound.

The provider drafts plain-text considerations with references for numeric economic and decision claims. The server and browser bind responses to the request and allow only supplied references. The rendered values come from the validated evidence. The guard rejects malformed, unsupported numeric or overtly deterministic content. It cannot prove that every qualitative inference or referenced metric is correctly characterized. The prompt and live factual assessment remain provisional.

Changed context or analytical evidence invalidates current advice and aborts the pending browser request. Valid current advice is included in the PDF. Live narrative is session-only. The editable project and user-authored Management Actions retain their existing format. When live AI is unavailable, the workspace and labeled provider-free preview remain available.

## Verified without the provider

- Desktop and 390 px Edge checks with controlled responses passed on both saved teaching projects. Verified actual request values and shape, loading, controlled errors, stale-response handling, current PDF parity, unchanged Management Actions and the unavailable preview.
- Contract and local server tests covered allowlisted references, stale IDs, malformed evidence, same-origin and session restrictions, and replay. The full suite reported 163 passed and one skipped. The Simulation production-mode build passed.
- The machine-options teaching project has expected profit change of $842K at three additional machines. The 90% lower bound at three is $135K versus −$598K at four, while four has greater upper-end opportunity. On the uncertain-inputs project, two additional machines have a 90% lower bound of $583K versus −$657K at four, with expected profit change of $645K versus $696K. These are verified analytical facts for the owner's risk-aversion question. They are separate from any Advisor evaluation.

## Live evaluation pending

Automatic approval review rejected the six-case live command before execution because the exact outgoing teaching evidence and management prompts were not established as authorized to the reviewer. No provider requests were made, no provider spend was incurred, and no actual baseline responses or refinement results exist. The provisional prompt stays at baseline. Remaining evaluation covers no context, the owner's risk-averse machine-count question, growth, the user-entered economic target, the strongest uncertainty and staged investment. Evaluate factual accuracy separately from communication, and refine only after observing concrete weaknesses. The candidate launch and evaluation remain local.

## Local launch

From `prototypes/scenario-coach` run:

```powershell
npx vite --config simulation-review/vite.config.js --port 46378 --strictPort
```

Open `http://127.0.0.1:46378/simulation-review.html`. To enable live mode for an approved local test, set `SIMULATION_LOCAL_AI=1` in the server process that already receives the authorized development credential. Leave it unset or set it to zero for provider-free review. The server's usage receipt records attempt count, elapsed milliseconds and provider token counts and estimated cost when available. It omits secrets, prompts and narratives.
