# Simulation Advisor matched-context and business narrative review

Continues `148a0eb` on `codex/simulation-coach` under Issue #26. [Live local preview](http://127.0.0.1:46412/simulation-review.html).

## Analytical consistency

The archived Insights-first risk-averse response used the machine-options workbook, with original 3, selected 4 and evaluated values 0, 3, 4, 7, 9 and 12. The leading expected profit change was $842,490 at three. The archived growth response used the uncertain-inputs workbook, with original 4, selected 5 and evaluated values 0, 1, 2, 4, 5 and 10. Four led at $695,602. The current review could not recover the exact payloads from the owner's separate hands-on session. The archived difference is explained by different workbooks and alternatives. It provides no evidence that context itself changed the calculated leader.

The new Edge harness generated risk-averse and risk-taking replies against each unchanged workbook and confirmed that, within each pair, every provider input field except business context was identical. The server computes the expected-profit leader from the evaluated rows and exposes it as a validated reference. The response guard also rejects the observed class of direct statements assigning the lead to another evaluated count. It does not alter simulation calculations or prevent a conditional choice on other grounds.

- On machine options, both final replies placed three first for expected profit. The risk-taking reply acknowledged the greater upper result at four and the weaker lower outcome, without calling that greater expected profit.
- On uncertain inputs, both named four as the expected-profit leader. The risk-averse reply conditionally preferred two for stronger protection against losses, using the correct $583K versus −$657K lower outcomes and $645K versus $696K expected outcomes.

## Management communication

The prompt keeps the Insights-first context and Set Clear Objectives → Analyze Alternatives → Apply Human Judgment sequence. The opening states the priority and conditional choice, the middle explains one economic trade-off once, and the closing identifies a management opportunity or action tied to the leading uncertainty. Forecasting's matched-context evaluation and Scenario's concise one-comparison format informed the revision. One provider call per user action remains.

The second live cycle delivered six of six; manual review found no contradiction in the matched expected-profit claims. The constrained case asked finance to verify cash timing and flexible purchase or leasing options, then linked incorporating those costs to validation of demand. The uncertainty case turned sales-demand sensitivity into a review of orders, conversion rates and forecasts. The first cycle delivered four of six and repeated the comparison more. Two otherwise useful drafts were withheld for phrasing that used guarantee language inside explicit negations. The final guard tolerates those observed negations while preserving the positive guarantee checks.

The three cited internal labels were absent from the final replies. Some replies still say “lower boundary” or “endpoint sensitivity,” or give a direction without a measurement threshold. These remain communication limitations. Free-form reasoning still cannot be fully proven by the factual guard.

Twelve actual Edge requests completed without retry. Usage was 20,164 input tokens, 2,294 output tokens, latency 1.946–3.053 seconds and estimated cost $0.003673. Exact bodies and raw and displayed replies are retained locally as `matched-style-round1-*` and `matched-style-round2-*` under `.artifacts/simulation-phase52a`. The full suite reported 165 passed and one skipped. The Simulation build passed. No deployment or changes to other Coaches.

To restart from `prototypes/scenario-coach`, use `npx vite --config simulation-review/vite.config.js --port 46412 --strictPort` with `SIMULATION_LOCAL_AI=1` and the inherited server-side development credential. Open either teaching project and generate advice from Decision Advisor.
