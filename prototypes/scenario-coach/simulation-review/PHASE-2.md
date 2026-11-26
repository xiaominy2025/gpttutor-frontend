# Simulation Coach Phase 2 acceptance

Implemented locally under [Issue #26](https://github.com/xiaominy2025/gpttutor-frontend/issues/26), from the reviewed Phase 1 commit `6a2b65b` and Scenario V0.93 Alpha. The review entry, benchmark evidence and teaching references are local. The [Phase 1 assessment](README.md) records the prior design preview. Its fixed example data were removed from the working prototype.

## Run the prototype

From `prototypes/scenario-coach`:

```sh
npm ci
npx vite --config simulation-review/vite.config.js
```

Open `http://127.0.0.1:5173/simulation-review.html` or the port printed by Vite. Upload a compatible formula-bearing XLSX. Review the uncertainty, decision and output mappings, choose a primary output and confirm the configuration. Enter the distribution parameters in the workbook’s underlying units. A percentage displayed as 6% uses 0.06. Confirm each row, enter distinct decision values, a draw count and a seed, then confirm the independent-input assumption. Use the results link after the run. Configuration, corrections and results are local page state. A reload clears them.

## What passed

- **Numerical checks.** Six new sampling and simulation tests verify theoretical triangular and Normal moments and CDFs across 100,000 samples per family, endpoint modes, seed bounds, repeatability, central interpolation, ties, objective direction, constant and extreme finite series, paired draws and workbook-state isolation. Phase 1’s two parameter validation tests remain in the suite. Local suite total was 132 passed, one existing skip and zero failures. Both the isolated build and the standard Scenario Alpha build passed.
- **Scope and calculation isolation.** The browser Worker compiles the existing `workbook-engine.js` evaluator from an edited snapshot once per run. Each draw supplies the same uncertainty values to every alternative, with a separate set of overrides for each evaluation. The reference worksheet remains on its confirmed values. Input edits invalidate results. Worker cancellation terminates the job and ignores stale completions.
- **Reproducibility.** A run records a 32-bit unsigned seed, draw count and algorithm version. Mulberry32 supplies uniforms, inverse-CDF sampling handles triangular inputs, and a Box–Muller transform handles Normal inputs. Repeating the same model, mappings, confirmed inputs, alternatives, draw count, seed and algorithm in the tested browser reproduced the same displayed results. The independent Python implementation matched despite using separate arithmetic.
- **Results and errors.** Coverage is a central, equal-tailed empirical percentile range using linear interpolation at index `p × (n − 1)`. Achievements use outcome ≥ target for maximization and outcome ≤ target for minimization, including ties. Coverage, target and direction changes consume the stored outcomes with no Worker restart. A thrown trial evaluation or a nonfinite or absent primary outcome increments that alternative’s invalid count. If any alternative has invalid trials, this prototype withholds the entire run’s statistics and bands. The browser test produced 1,000 invalid trials at the zero decision and verified the withheld display. There is no automatic decision recommendation.
- **Browser flow.** Headless Edge 157 passed XLSX import, meaningful primary-output selection, parameter confirmation and invalidation, same-seed reruns, worksheet correction, cancellation, target and coverage interaction, and desktop and 390 px layouts. Observed requests stayed on loopback, with no API calls.

## Two teaching-model demonstrations

Both use 5,000 matched draws and seed 123456. The independent Python reference uses the workbook’s economic inputs and formulas for capped production, incremental contribution, equipment cost and status-quo overhead. It preserves the existing D35 overhead calculation. All six alternatives matched the independently calculated mean, 80% and 95% bounds at displayed currency precision, and the target probabilities in both directions.

**Machine Decision Options.** Four triangular inputs taken from the source ranges and explicitly confirmed. At the $750,000 profit target, one, two and three additional machines reached the target in 0%, 2.10% and 83.82% of trials, respectively. Three machines had mean incremental profit **$842,490** and an 80% range of **$442,885 to $1,023,857**. The 80% range at two machines was tighter at **$613,279 to $721,874**.

**Simulation Uncertain Variables.** Three source-based triangular inputs and an explicitly entered illustrative Normal unit-price growth assumption, with mean 2% and standard deviation 0.5 percentage points. The original uses triangular price growth. At the $500,000 target, one, four and six additional machines achieved 0%, 68.84% and 11.70%, respectively. Four machines had mean incremental profit **$695,602** and an 80% range of **−$344,065 to $1,256,326**. Six machines had mean **−$546,580** and an 80% range of **−$1,817,822 to $558,211**.

For the browser demonstrations, `python simulation-review/teaching-reference.py <source-directory> <output-directory>` verifies the originals’ SHA-256 hashes and creates separate evaluator copies. The script unwraps the four known Solver input functions and the machine parameter where present, strips the exact output markers and excludes the old Solver statistics formulas. The economic formulas and caches are preserved. The prototype processes these temporary copies via ordinary XLSX import. It has no general Solver conversion feature. The originals were preserved and the saved Solver charts and statistics are separate from these new runs.

## Performance and compatibility

The machine-options browser run took about 0.27–0.28 s at 1,000 draws, 0.90–0.93 s at 5,000 and 1.92–1.97 s at 20,000, with three alternatives. The other teaching workbook took 0.89–0.96 s at 5,000. These are two click-to-visible observations per size and include the test browser’s wait behavior.

On a Windows laptop with an Intel Core Ultra 7 155H, the actual Worker evaluated three alternatives for the following synthetic six-sheet workloads. Browser-timer delay is excess over a 20 ms interval. The synthetic matched outcomes were separately checked for the expected five-unit difference.

- **256 formulas, 1,000 draws per alternative:** 0.87 s Worker wall time, 1.0 ms maximum timer delay.
- **256 formulas, 5,000 draws per alternative:** 5.25 s wall time, 67.9 ms maximum delay.
- **2,506 formulas, 1,000 draws per alternative:** 7.28 s wall time, 47.8 ms maximum delay.

The timer kept firing during each Worker job. These are single observations on one device, with Worker startup and sorting included, and synthetic parsed sheets for the larger cases. Larger XLSX parsing and visual rendering, Worker reuse, peak memory and slower devices remain unmeasured. The prototype requires an entered draw count, with no selected product default. It uses temporary guardrails of 30 alternatives, one million evaluated outcomes and 50 million estimated formula or input operations per run.

The evaluator retains Scenario’s supported arithmetic, MIN and SUM, cell references and certain named references. Direct Solver functions, external links, arrays, macros and iterative workbooks remain outside this prototype. Model mappings can retain secondary outputs, and Phase 2 simulates the selected primary outcome. Normal sampling has unbounded support and does not apply domain clipping. Probability and percentile displays are conditional on the model and independently sampled inputs. No hosted work or paid AI calls occurred.

## Owner decisions for the next milestone

1. **Sensitivity.** Choose comparison fixtures before selecting a method. Test whether rank-based screening detects the intended drivers in monotonic, nonmonotonic and interacting models, and decide how to handle dependence before interpreting driver rankings.
2. **De-risking.** Decide whether to show paired differences against a user-selected reference, such as the probability of improvement and a percentile range for the incremental effect. The engine maintains matched draw order internally. The current display uses sorted marginal outcomes. Paired evidence would require retaining or aggregating aligned differences in the Worker. Review feasible decision bounds and whether to allow numerical ranges or constrain values to discrete choices.
3. **Operating limits.** Approve representative device and XLSX workloads, domain treatment for Normal draws, and whether to permit reporting complete alternatives when another alternative fails. Keep the run seeded and its assumption explicit.

Phase 2 ends at local acceptance for collaborative review.
