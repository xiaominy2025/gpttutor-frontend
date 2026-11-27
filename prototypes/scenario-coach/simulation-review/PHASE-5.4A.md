# Phase 5.4A.1 local acceptance

The economic-impact tornado is now the primary chart in the separate collapsible Sensitivity Analysis panel. It uses Scenario's Tornado component. Its reference evaluates the workbook at the expected value of each confirmed uncertainty. Each row varies only that input between its theoretical 10th and 90th percentiles. The workbook's configured decision value stays fixed. No preview parameter is required.

Bars are ordered by the absolute difference between the two endpoint outcomes, including one-sided or flat ranges. Tooltips retain both input-to-outcome mappings and the existing Spearman rank association when a matching simulated current decision is available. This preserves the distinction between monetary endpoint effects and monotonic sample association.

## Independent numerical evidence

The local phase54a-independent.py reference uses SciPy percentiles and the workbook's source economic constants. Phase 5.4A tests cover all four distributions, PERT endpoint modes, capacity thresholds, positive and negative endpoint effects, an interior extreme with equal endpoints, and workbook-state isolation. In the teaching models the reference is $933,500 at three additional machines and $1,176,666.67 at four. Sales demand has the widest economic endpoint spread in both, at $108,318.90 and $1,123,318.90 respectively. Unit price can lead the rank screen in the machine-options workbook while demand has the widest endpoint spread. In the second model demand leads both.

Fixed-cost growth of 1.3% and 3.7% produces $909,596 and $958,556 in the three-machine case. At this baseline the comparator reapplies growth to already adjusted fixed costs. The independent result agrees with the positive association, including +0.147449 in the historical all-Triangular seeded reference. No correction to the economics was needed.

The two endpoints do not establish bounds on all intermediate outcomes. In the quadratic fixture a sweep finds the interior minimum even though the endpoint spread is zero. The sweep is useful for targeted follow-up when reversals matter. It is not needed to reproduce the teaching comparisons.

## Histogram follow-up

The same equal-width bars retain their original heights and probabilities. Red and green are horizontal clips that meet at the target in Likelihood mode and at the expected outcome in Confidence mode. Color indicates the side of the reference in the visual plot. Complementary likelihood probabilities still come from comparing each sampled outcome with the target.

## Browser evidence

The phase54a-primary-check.cjs harness opens both teaching projects in ordinary desktop and emulated mobile Edge. It compares references, endpoint pairs and ranking against the independent JSON. It checks that confidence, target and mode changes leave the tornado and Worker count unchanged, and that workbook formula and distribution changes update the chart after reconfirmation. It also checks the histogram clip boundaries against each reference line, held bin geometry, and complementary shares against actual Worker outcomes. Browser screenshots are retained under .artifacts/simulation-phase52a.
