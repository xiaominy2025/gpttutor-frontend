# Economic-impact sensitivity preview

Phase 5.3A's final histogram uses density for nonconstant results, calculated as count divided by completed trial count and bin width. It splits bins at the active comparison reference and uses a point marker for a constant outcome or ties exactly at the observed upper boundary. The target field formats the displayed amount without rounding the stored target. The separate collapsible Sensitivity Analysis panel retains signed Spearman in the ordinary workspace.

## Review candidate

Open the same local Simulation page with the query parameter `sensitivity-preview=1`. The Sensitivity Analysis panel shows an alternative chart for this review session. The ordinary workspace continues to show Spearman. The preview reuses Scenario's Tornado component and evaluates the workbook with only the intended uncertainty-input overrides. Decision inputs remain at their workbook values. It does one reference evaluation at all distribution means and two endpoint evaluations per input. The reported ordering uses the absolute difference between the endpoint outcomes. The tooltip gives both input percentiles, their associated outcomes, and the matching run's rank correlation where available.

The reference is the economic model evaluated at expected inputs. It can differ from the simulated mean because of nonlinearities and capacity thresholds.

## Independent evaluation

The local Python reference uses SciPy for all four distributions and independently reconstructs the teaching workbook economics from XLSX baseline constants. The local browser harness compares the actual workbook evaluator to that reference.

- Machine options at three additional machines. Expected-input reference $933,500. Sales demand ranks first by endpoint spread ($108,319), then unit price ($96,116), material price ($75,496), and fixed cost ($48,960). The price rank association can lead while the demand endpoint spread is larger.
- Uncertain-inputs model at four additional machines. Expected-input reference $1,176,667. Sales demand ranks first by endpoint spread ($1,123,319), then price ($127,087), material ($99,822), and fixed cost ($31,680). Capacity truncates the high-demand case. Material growth has a negative relationship at the endpoints in both models.
- At the machine-options baseline, fixed-cost growth from 1.30% to 3.70% changes profit from $909,596 to $958,556. The independent formula includes the comparator's repeated growth adjustment. This is consistent with the positive Spearman result for that case. The association depends on the workbook, decision and distributions.

The endpoint spread communicates economic units and a specific move in each assumption. It can miss a threshold outside the selected percentiles, interior extrema, or interactions. The quadratic fixture has equal endpoints and a different reference. A Scenario-style sweep can reveal interior extrema under the same fixed-input convention. It remains a targeted follow-up if a material nonmonotonic case warrants it. Spearman uses the joint trial outcomes as a complementary monotonic screen and can also miss reversals.

Browser harnesses, independent JSON, and screenshots are retained under .artifacts/simulation-phase52a. No primary-method replacement is proposed for release before owner review.

The same seeded sessions were also re-evaluated independently with SciPy Spearman. At three machines, unit price led signed absolute association (about +0.572), followed by material (−0.458), demand (+0.365) and fixed cost (+0.249). At four machines on the second model, demand led both methods (+0.823), followed by price (+0.252), material (−0.212) and fixed cost (+0.027). All eight displayed scores agreed at two decimals. The older all-Triangular, 5,000-run reference remains independently reproduced at +0.147449 for fixed costs in the three-machine case.

To restart the review from prototypes/scenario-coach with the existing dependencies, run npx vite --config simulation-review/vite.config.js --port 46354 --strictPort. Open /simulation-review.html for the regular workspace or add ?sensitivity-preview=1 for the tornado.
