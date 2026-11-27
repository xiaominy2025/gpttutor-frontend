# Simulation Coach Phase 5.3A local acceptance

## Execution and results

Analysis Configuration now discloses independent inputs and offers one run setting, defaulting to 1,000. Its Scenario checkmark validates the mappings, parameters, count and existing work budget. Confirming starts the Worker and opens Simulation Results. The initial run evaluates the model's current decision. A later Compare alternatives action uses the same seed so matching decisions receive identical uncertainty draws. Seed and replay mode are saved. Existing comparison projects reopen in their original mode.

Explore Simulation Results provides central coverage (80% by default), optional target and inclusive At least and At most directions. Those controls use existing outcomes. Cancellation stops the active Worker. Failed or incomplete runs withhold their statistics. The sampling implementation and worker protocol are unchanged.

## Previous failure

The Phase 5.2A browser reproduction reached the generic number error with a blank Random seed, a valid count, accepted independence and entered alternatives. A second try with a seed and blank alternatives reached the separate two-value requirement. Neither started the Worker. The previous independence checkbox also gated the Run button. Configuration now discloses that assumption directly and runs without an alternatives list or target.

## Evidence and reproduction

The Edge harness in .artifacts/simulation-phase52a/phase53a-browser-check.cjs tests the two compatible teaching workbooks at desktop and a 390 px emulated viewport. It checks highlighted confirmation, automatic seed, no-target completion, percentile and direction changes without another Worker request, exact baseline replay, identical outcomes for the same decision in a later comparison, Excel and PDF, and legacy replay. It holds a Worker request to exercise cancellation and injects a Worker error to exercise the failure display. A real worksheet formula with a zero denominator on one seeded draw checks that invalid trials suppress results exploration and export. Settings, results, progress and failure screenshots live beside the harness.

Run from prototypes/scenario-coach with npm dependencies installed.

```powershell
npx vite --config simulation-review/vite.config.js --port 46348 --strictPort
```

Open http://127.0.0.1:46348/simulation-review.html.

## Likelihood and confidence refinement

The results use one empirical histogram, split at the expected value for coloring. Confidence mode shades the selected central interval and uses the accepted percentile interpolation. Likelihood uses a strict below-target count and its inclusive complement. The slider stays within the observed domain while a typed target can lie outside it. For constant outcomes the slider is disabled and the numeric target remains editable. The selected mode, confidence, target and whether the target is user-defined are saved. An automatic target follows the mean. A user-defined target survives a rerun of the same output and format.

Signed Spearman rankings retain the same calculation and display two decimals. Running compare-sensitivity.py against the pinned native-Excel-validated teaching reference yields fixed-cost growth rho +0.147449 for the machine-options model at three machines, seed 123456 and 5,000 runs. In the independent economic reconstruction the fixed-cost term in incremental profit is 4,000,000(1+g)g minus 720,000ng, where g is fixed-cost growth and n is additional machines. The positive comparator term comes from applying growth again to the adjusted overhead. The derivative is positive across the teaching range at n=3. The observed rank coefficient therefore needs no correction and is conditional on the workbook and decision.

The phase53a-modes-check.cjs browser harness inspects both teaching models, exact seeded replay, histogram frequency totals, percentile boundaries, tie-inclusive target probabilities and unchanged sensitivity using the Worker output. It also covers outside-range and constant outcomes, output-target persistence after rerun, and current-mode Excel and PDF evidence. Desktop and 390 px emulated mobile screenshots are in the local .artifacts/simulation-phase52a folder.

## Final probability chart refinement

This review supersedes the earlier density-axis presentation. The vertical axis is Probability (%). Equal-width bins show the number of outcomes in the bin divided by the total. The bins and tick scale stay fixed between the two modes. A bin that crosses the active reference stacks its actual counts below and at or above that reference. The likelihood range bar represents economic distance and meets the target marker. Constant outcomes use a single 100% bin and a point on the economic range.

The local phase53a-percent-check.cjs and phase53a-percent-edge-check.cjs harnesses verified both models, fixed bins and scale, 100% total, target and bar alignment, centered probabilities, narrow confidence labels, an automatic target equal to the mean, outside and constant outcomes, grouped target display, K-to-M rounding, saved replay, exports, and unchanged sensitivity. The current screenshots use the phase53a-percent prefix in .artifacts/simulation-phase52a.
