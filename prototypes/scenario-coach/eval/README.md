# Scenario Decision Advisor V0.65 evaluation

## Budget gate

The existing production role returned `AccessDeniedException` on a read-only `GetItem` for the current UTC month's hosted Navigator/Forecasting budget record. Shared spend, reservations and remaining allowance could not be confirmed. No live optimization, generation or evaluator requests were made for V0.65.

Forecasting's local evaluation ledger tracks local requests and cannot establish the hosted balance. The live runner fails closed unless the current hosted balance can be read. It rechecks that balance before each dispatch, preserves $0.50 for ordinary usage, and accounts conservatively for recorded local spending. It reuses the existing durable Forecasting evaluation ledger and credential. Each phase has a hard request and worst-case cost limit. The default pilot plans up to 66 generation and judge requests at a combined maximum estimated $0.054912, below the requested $2 exercise ceiling. The existing local shared evaluation cap and call limit also apply and may stop a phase sooner. Cached calls can be resumed when the same approved lane has sufficient capacity. The hosted read is a snapshot. It cannot atomically reserve hosted spending, so leave headroom and stop if hosted and local activity cannot be reconciled.

## Method and cases

Forecasting's local harness and comparison workflow supplied the model for separate versioned prompts, fixed cases, bounded paid dispatch, durable memoization, blind comparisons, regression gates, and final human review. Scenario reuses its token bound, provider meter and deterministic screening. The Scenario judge adds the 0–5 weighted rubric and a checklist of material reliability failures. No Forecasting source changed.

`prompts.mjs` keeps the unchanged V0.61 production prompt and the shared GPT-6 Luna configuration as the baseline. Generation and judging both use the existing 640 output-token envelope, no reasoning effort, default service tier and storage disabled via the shared provider. The three candidate overlays emphasize strategy as a decision criterion, adaptive monitoring and review, or judgment about the opportunity cost of caution. Only the first two are scheduled by default, to bound the initial pilot. No variant is wired into the app.

`cases.mjs` contains 12 labeled synthetic fixtures, six development and six holdout, frozen before any evaluation. The development cases cover capacity downside and upside, constrained liquidity, growth, pricing, and operating cost. Holdouts cover missing strategy, low sensitivity, risk–return trade-offs, improvement across the evaluated scenarios, multiple uncertainties, and an indivisible commitment. The two reference workbooks are exercised separately in integration tests. Their archived V0.61 responses provide qualitative baseline evidence, outside this synthetic dataset.

## Rubric and gates

- **Business implications (25%).** Weak: repeats results. Satisfactory: identifies a specific business consequence. Excellent: explains how the relevant trade-off changes the decision.
- **Human judgment (20%).** Weak: prescribes a winner. Satisfactory: weighs risk and return. Excellent: connects exposure, opportunity and organizational ability to absorb the consequences.
- **Adaptive thinking (20%).** Weak: generic monitoring. Satisfactory: identifies a relevant signal and a review. Excellent: connects the signal to an economically meaningful, practicable change in commitment.
- **Factual grounding (15%).** Weak: evidence is ambiguous or misrepresented. Satisfactory: material claims are supported. Excellent: calculated outcomes, typed alternatives and feasibility conditions are clearly distinguished.
- **Strategic alignment (10%).** Weak: echoes or invents context. Satisfactory: uses a relevant priority. Excellent: turns conflicting priorities into a concrete decision criterion.
- **Narrative quality (10%).** Weak: formulaic or repetitive. Satisfactory: concise and readable. Excellent: specific, coherent and economical.

Score 0 for absent or harmful, 1 for materially weak, 2 for partial, 3 for satisfactory, 4 for strong, and 5 for exceptional. The judge sees anonymous response pairs in reproducible hashed order and scores each response independently. Pairs that exceed the shared byte-based input bound are judged as separate anonymous responses without truncation. Deterministic checks flag empty drafts and unsupported numerals, including plausible formatting conversions. A flagged numeral requires review because extracted numbers alone do not prove grounding. The judge separately identifies material invented facts, probabilities or strategy, misstated scenarios or sensitivity, confused alternative identities, unsupported superiority, causality or optimality, unconditional action triggers, and material coaching violations. Any unresolved gate blocks automatic selection regardless of score. A qualifying candidate also needs a weighted mean of at least 4, a gain of 0.25, and no case regression of 0.5 or more. Only the frozen development winner can enter holdout.

Automated review is an aid. A judge can miss semantic scope errors, prefer phrasing, or penalize legitimate rounding. Check samples and flagged cases against the structured facts before adopting a prompt.

## Commands

```text
node eval/run.mjs plan
node eval/run.mjs mock development
node eval/run.mjs mock holdout
```

Use the same optional candidate IDs after the phase argument for every command. The offline mode verifies the pipeline using fixed test responses and scores. Its results are not evidence of model quality. Results and per-call cache entries live under ignored `advisor-optimization.local/` with distinct mock and live directories. The manifest fingerprints the fixed inputs. An interrupted phase can reuse completed call records. A completed phase cannot be repeated in place.

The live command is `node eval/run.mjs live development` with `SCENARIO_OPTIMIZATION_LIVE=1` and the existing approved server-side OpenAI credential. The read-only hosted usage prerequisite must be resolved first. If the development run freezes a qualifying candidate, run `node eval/run.mjs live holdout` with the same configuration. There is no unattended iteration. V0.65 retains V0.61 until a live candidate passes both phases and is reviewed.

## Archived V0.61 baseline observations

In the previous live outputs, the liquidity example distinguished profit from liquidity and used monthly customer commitments for a scale and leasing review. Its identical-context replay was 192 words. The four current-context responses were 205–215 words. The staffing response overgeneralized an improvement that applied only to the worst case. The revised capital comparison also needed clearer separation of complete-scenario preference reversal from a one-variable curve comparison. These are historical observations, not paired scores on the frozen synthetic dataset. Paired baseline, candidate and holdout quality results remain pending.

A retrospective manual pass on the five archived final drafts used the rubric dimensions in the order listed above:

- Capital baseline: 4 / 4 / 4 / 4 / 4 / 3, weighted 3.90. The staged alternative was conditional and tied to demand, with some numerical and boundary recap.
- Capital liquidity: 4 / 4 / 5 / 4 / 4 / 3, weighted 4.10. Monthly review made the adaptation specific. Profit evidence alone cannot establish liquidity protection.
- Revised reference: 4 / 4 / 4 / 3 / 4 / 3, weighted 3.75. The scope of the sensitivity claim requires grounding review.
- Staffing: 4 / 4 / 4 / 2 / 4 / 3, weighted 3.60. The worst-case improvement was stated too broadly, a material scenario-grounding failure regardless of score.
- Identical-context liquidity replay: 4 / 3 / 4 / 4 / 4 / 4, weighted 3.80. The lease review was practical. The instruction to retain the smaller commitment needed more judgment about feasibility and priorities.
