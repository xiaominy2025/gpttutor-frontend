# Scenario Decision Advisor V0.65.1 evaluation

## Live authorization and metering

V0.65.1 explicitly authorizes the local live optimization. The harness no longer reads the hosted monthly ledger or applies a separate $2 optimization cap. It shares the approved server-side credential and Forecasting local meter with ordinary Advisor generation. The existing meter records token use, estimated cost and unreconciled reservations. The explicit mode flag, fixed datasets, per-phase request bounds and single comparison pass protect against unintended loops. Provider and hosted production limits are unchanged.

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

The live command is `node eval/run.mjs live development` with `SCENARIO_OPTIMIZATION_LIVE=1` and the existing approved server-side OpenAI credential. If the development run freezes a qualifying candidate, run `node eval/run.mjs live holdout` with the same configuration. There is no unattended iteration. The versioned V0.61 baseline remains available independently of the active local prompt.

## V0.65.1 live results

Round one tested the V0.61 baseline against two prompt overlays on six development cases. Strategy scored 4.34 against 4.33 and was blocked on four cases. Adaptive scored 4.32 against 4.33 and was blocked on two. Some numerical flags involved arithmetic derived from valid scenario values. The judge also occasionally conflated the impact of the sensitivity sweep with causality. An irregular judge failure label was preserved as a blocking flag. These limitations warrant human inspection of the raw examples.

Round two reused the baseline drafts and tested `judgment-v2`, which asks for decision-specific reasoning without numerical recap and explicitly bounds sensitivity and probe claims. It scored 4.53 against 4.33, with no flagged development cases. The gain was below 0.25 and the cash-constrained case regressed. A diagnostic-only pass on the six untouched holdouts scored 3.85 against the baseline's 4.28. It flagged the all-case improvement and multiple-uncertainty cases and found three case-level regressions. The runner kept the diagnostic result ineligible for promotion. `judgment-v2` is the strongest development candidate to inspect, and V0.61 remains active in the live browser.

The two rounds and diagnostic holdout used 73 actual generation and judging requests. The existing shared local meter recorded 42,955 input tokens, 12,307 output tokens and an estimated $0.011551, with no unsettled reservation. Measured request latency was 1.3–12.6 seconds with a 2.9-second median. A separate browser smoke request was used to verify live generation. The local reports retain paired drafts, blind judge scores, flags and latency. The metric deltas apply to this evaluation sample.

## Archived V0.61 baseline observations

In the previous live outputs, the liquidity example distinguished profit from liquidity and used monthly customer commitments for a scale and leasing review. Its identical-context replay was 192 words. The four current-context responses were 205–215 words. The staffing response overgeneralized an improvement that applied only to the worst case. The revised capital comparison also needed clearer separation of complete-scenario preference reversal from a one-variable curve comparison. These observations precede the paired evaluation above.

A retrospective manual pass on the five archived final drafts used the rubric dimensions in the order listed above:

- Capital baseline: 4 / 4 / 4 / 4 / 4 / 3, weighted 3.90. The staged alternative was conditional and tied to demand, with some numerical and boundary recap.
- Capital liquidity: 4 / 4 / 5 / 4 / 4 / 3, weighted 4.10. Monthly review made the adaptation specific. Profit evidence alone cannot establish liquidity protection.
- Revised reference: 4 / 4 / 4 / 3 / 4 / 3, weighted 3.75. The scope of the sensitivity claim requires grounding review.
- Staffing: 4 / 4 / 4 / 2 / 4 / 3, weighted 3.60. The worst-case improvement was stated too broadly, a material scenario-grounding failure regardless of score.
- Identical-context liquidity replay: 4 / 3 / 4 / 4 / 4 / 4, weighted 3.80. The lease review was practical. The instruction to retain the smaller commitment needed more judgment about feasibility and priorities.
