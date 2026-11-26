# Simulation Coach Phase 3 local acceptance

Continues the reviewed Phase 2 commit `bf36732` on the isolated Simulation branch. See [Issue #26](https://github.com/xiaominy2025/gpttutor-frontend/issues/26) and the [Engent Labs Playbook](https://github.com/xiaominy2025/gpttutor-frontend/blob/main/docs/ENGENTLABS_DEVELOPMENT_DEPLOYMENT_PLAYBOOK.md).

## Sensitivity method and recommendation

Use one signed Spearman ranking, sorted by absolute association, for the decision currently shown in the outcome distribution. Spearman correlates the midranks of the actual joint input draws and their aligned economic outcomes. The sign indicates the usual direction of association, and a constant input or output has undefined association. This is an investigation aid conditional on the confirmed model, decision and independent-input distributions. The score has no economic units and cannot establish causal importance.

The Scenario-style comparison reuses the principle in `current-sensitivity.js`: hold all other terms at a reference, sweep 65 points across the variable's range and rank the spread between the highest and lowest economic outcome. The evaluation used the triangular supports and modes, and central 80% Normal endpoints and the mean for the illustrative Normal input. The spread is in economic units. It can expose thresholds and reversals the rank correlation misses. Baseline and range choices can dominate its ordering, and an interaction can disappear at a single fixed reference.

- **Machine Decision Options.** At one machine, both methods ranked fixed cost growth first. At two machines, rank correlation led with price growth (ρ 0.747). The sweep led with demand (economic spread $612,000, despite ρ 0.091) because its low endpoint crossed a capacity threshold. At three machines, price led the rank screen (0.564 versus demand 0.490), while the demand sweep spanned about $1.63 million.
- **Simulation Uncertain Variables.** Both ranked fixed cost growth first at one machine and demand first at four and six. At four machines, demand had ρ 0.904 and a sweep spread of $2.65 million. Rank and sweep ordering differed for price and material, partly because the Normal sweep was deliberately limited to central coverage.
- **Synthetic cases.** For the monotonic nonlinear function x³ + 0.1y both methods identified x. For x² + 0.1y, Spearman ranked y ahead (about 0.239 versus 0.027), while the sweep found x changed output by 1.0 compared with 0.2 for y. For x × y at a zero reference, both one-at-a-time spreads were zero and both marginal associations were near zero. An interaction-aware investigation needs a targeted experiment.

Spearman is the primary screen because it uses the actual sampled assumptions and needs no additional workbook evaluations. The complementary sweep is documented and reproducible as an evaluation tool. There is one sensitivity plot in the prototype. A guided threshold or interaction investigation can be considered separately after owner review.

## Decision trade-offs and invalid cases

The existing confidence-band chart retains the actual decision values and matched draws. The decision table presents expected outcome, lower and upper bounds of the central coverage range, and probability of meeting a target. The lower bound is emphasized for a maximizing objective and the upper bound for a minimizing objective. Target achievement includes equality in both directions. Changing coverage, target or direction uses the existing outcome series. Changing the displayed alternative also updates the sensitivity ranking without re-running. The prototype does not select a preferred alternative.

Decision values must be distinct and finite. The mapped decision and uncertainties must be distinct editable numeric workbook cells. Structural violations abort before the first trial. Negative finite results remain valid. Individual trial calculation failures are counted; any invalid alternative retains Phase 2's policy of withholding the entire run's statistics, decision band and sensitivity ranking.

## Operating recommendation

Start with 1,000 draws per alternative and increase only when the reported percentile bounds or probabilities need more stability. The prototype offers one draw-count setting, supports up to six alternatives and 20,000 draws per alternative, and applies a 10-million-work-unit guard based on draws × alternatives × the larger of formula count and uncertainty-input count. Very large workbooks can require fewer alternatives or draws even when the separate limits allow more. This is a local safeguard, not a runtime guarantee.

At the caps with twelve uncertainty inputs and six alternatives, aligned Float64 sample and outcome buffers require 2.88 MB, with about 2.08 MB more for rank buffers and excluding transient sort arrays, workbook/evaluator state, structured cloning and browser overhead. Peak process memory was not measured. Progress reports completed matched draws, followed by summarization. Cancellation terminates the Worker and its stale messages are ignored. The original seed and sampling algorithm are preserved.

## Numerical and browser acceptance

On Windows and headless Edge 157, three alternatives in the 55-formula teaching workbook took 0.26 s at 1,000 draws, 0.91 s at 5,000, and 1.93 s at 20,000. The second teaching workbook took 0.91 s at 5,000. The expanded 555-formula XLSX took 1.41 s at 1,000 and 4.52 s at 5,000, with the same validated profit and ranks. These were single click-to-visible timings, including browser automation waits. The separate 2,506-formula synthetic Worker test took 7.57 s for 1,000 draws across three alternatives, and the worst observed main-thread timer delay over a 20 ms interval was 50.4 ms. It verified matched differences of five outcome units. The timings are provisional and device-specific.

Both local builds passed, including the standard Scenario Alpha build. The suite returned 134 passes, one existing skip and zero failures. Unit references include tied ranks, constant outcomes, sign reversals across matched alternatives, valid negative outcomes and rejection before progress for structurally invalid mappings. Browser tests matched independent rank calculations on all six teaching alternatives and reproduced the prior mean, 80% and 95% bounds and threshold probabilities in both directions. They also verified the adverse bound emphasis, retrospective updates without new Worker runs, cancellation, incomplete-run handling and the 390 px layout. Desktop and mobile screenshots were saved. Observed requests stayed on loopback and included no API calls.

## Reproduce locally

From `prototypes/scenario-coach`, run `npm ci`, then `npx vite --config simulation-review/vite.config.js`. Open `/simulation-review.html` at the printed loopback address. Run `npm test` for the regression suite. The reviewed Phase 2 [workbook instructions](PHASE-2.md) generate the two pinned evaluator copies and `independent-reference.json`. The original Solver workbooks remain unchanged.

- Run `python simulation-review/compare-sensitivity.py <independent-reference.json>` to reproduce the independent teaching and synthetic comparison.
- Run `python simulation-review/expand-benchmark-workbook.py <machine-options-evaluator-demo.xlsx> <new-output.xlsx>` to create the 555-formula evaluator workbook. It adds 500 cached formulas without modifying the model's primary profit equation.
- Browser evidence, screenshots and the optional Edge/Playwright reproduction script are retained locally in the sibling `simulation-phase3` evidence folder. The browser harness expects the teaching copies, expanded workbook, Phase 2 reference and method comparison JSON in that folder. Run it from `prototypes/scenario-coach`. Set `PLAYWRIGHT_PACKAGE` to the installed Playwright module where needed.

No deployment, shared platform changes or paid AI calls. Review the single sensitivity screen, provisional operating guardrails, and whether guided threshold or paired-difference investigations are warranted before expanding scope.
