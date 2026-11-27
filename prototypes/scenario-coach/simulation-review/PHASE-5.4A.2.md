# Phase 5.4A.2 local acceptance

Group 3 uses Scenario's DecisionDial. Its square marks the confirmed workbook value and its pointer marks the selected alternative. The dial edits a comparison range while leaving the workbook and Group 2 untouched. The reset returns the selection to the original. Confidence starts at 80% and changes empirical percentile boundaries over existing outcomes.

Whole-number workbook formats use a one-unit increment. The Simulation adapter also treats integral General-format originals as whole numbers, which keeps both teaching models on integer machine counts without relying on a label. Decimal and percentage values use the continuous Scenario dial. The configured range describes feasibility. Where the original sits outside a discrete range with six values, the six-point cap takes priority so the original can still be shown with the selected value and feasible endpoints. For larger ranges, the background sample is spread across the range, and an unevaluated selection replaces a representative point.

The original Worker series seeds a bounded comparison cache. Each request sends only missing values, uses the same seed and draws, and is guarded against superseded results. The original result survives cancellation or an invalid comparison. Invalid comparison trials withhold the comparison statistics. Saved projects store the dial settings and reproduce the outcomes from the embedded workbook and seed. Earlier projects open with their old alternatives defining the starting range and selection. Excel contains a separate numeric Decision Comparisons sheet, PDF includes the comparison, and the existing factual Advisor evidence can use completed comparisons.

## Numerical and browser evidence

The independent Python reconstruction and Edge agree for every sampled output across eight tested decisions in the first teaching model and ten in the second. Means and empirical boundaries agreed within $0.00001. Edge verified actual spacing, integer increments, original and selected states, reset, exact tooltips, a single new-value request, cancellation and retry, unchanged Group 2 output, confidence updates without another Worker, and saved replay. Desktop and emulated mobile were exercised.

For the teaching files at 5,000 draws, single misses took about 0.17–1.15 seconds and completed multi-value comparisons about 0.34–3.36 seconds across local Edge reruns. These are observed Worker request timings on one machine. They are not product latency guarantees. Guardrail limits were retained.

The local evidence folder .artifacts/simulation-phase52a contains phase54a2-browser-check.cjs, phase54a2-independent.py, phase54a2-presentation-check.cjs and desktop/mobile screenshots. Run from prototypes/scenario-coach. Restart the preview with `npx vite --config simulation-review/vite.config.js --port 46364 --strictPort` and open `/simulation-review.html`.

## Final Group 3 presentation

Reset is an icon in the Decision Alternatives heading. The dial indicators provide direct tooltips. Touch can inspect a marker without moving the dial. Pointer focus hides the dial outline while keyboard focus retains a subtle border. Confidence controls share a row below the dial.

The upper and lower confidence fills mean above and below expected. Their polygons stop at the empirical interval even when the mean is outside it. The chart inserts visual crossings where the mean line enters or leaves that interval. Intermediate lines and fill are guides, as explained in the heading tooltip. Original and Alternative summaries remain visible.

The local phase54a2-final-ui-check.cjs harness verified both teaching projects in Edge at desktop and touch-enabled emulated mobile sizes. It checked reset placement, pointer and keyboard focus, dial tooltips, touch inspection, aligned controls and the final charts. A synthetic browser fixture rendered means outside opposite sides of the range and verified both fills stayed inside the interval.
