# Simulation Advisor Insights-first local review

Continues `0637d3d` under [Issue #26](https://github.com/xiaominy2025/gpttutor-frontend/issues/26) and Playbook v2.5. [Open the live-enabled local preview](http://127.0.0.1:46408/simulation-review.html).

## Reuse and architecture

Scenario's `advisor-context.mjs` and accepted compact `advisor-v073.mjs` separate Discover Insights, objective, alternative and business context from full validation facts. Simulation follows that pattern. The provider input leads with the economic objective and direction, then Discover Insights for performance, influential uncertainties and the selected comparison. The performance statement uses the same deterministic formatting path with validated reference tokens. Sensitivity and decision summaries condense the same analytical state. The supporting portion provides the original outcome and target, relevant evaluated alternatives, coverage, objective-aware rankings, endpoint evidence and assumptions. No workbook bytes, raw draws or distribution parameter arrays are sent. The application retains the complete validated state for output checks.

Forecasting's accepted V9 development compared actual responses with fixed analytical evidence under contrasting business conditions and assessed managerial judgment separately from factual accuracy. Simulation reused that approach and maintained the numerical facts across the risk and capital contexts. Evaluation was a development loop. Each user interaction still makes a single generation request through the same provider client, with no AI judge, additional runtime agent or retry.

The prompt follows Set Clear Objectives → Analyze Alternatives → Apply Human Judgment. It asks for the strongest economic choice that fits the priority and a business action or monitoring condition. The compact support gives explicit expected-outcome, downside and upside leaders so an investment's size does not stand in for its economic risk. A clear staging request with a current distinct alternative uses a shorter context and the deterministic paired comparison. The staged plan itself still requires fresh evaluation. The owner risk-aversion question and the earlier staging and target failure cases were retained.

## Iteration and results

The previous full six-case follow-up displayed six replies, with staging feasibility and target repetition requiring a focused recheck. This Insights-first round added risk-neutral and capital-constrained cases and retained the contrasting risk-taking and risk-averse prompts.

- Round 1 placed formatted chart numbers inside the insight prose. All eight drafts copied bare values and were withheld. Their qualitative economics were often sound, but the output contract was unreliable.
- Round 2 tokenized the insight values and delivered four of eight. Manual review found a draft that treated zero machines as more conservative despite three machines having both a better lower outcome and higher mean. Other drafts inserted a complete comparison in a sentence with unrelated decision references.
- Round 3 supplied explicit objective-aware leaders and removed the complete pair token from the main comparison narrative. Four of eight displayed. The risk-averse, risk-neutral and capital-constrained answers improved. Several other drafts still repeated comparison facts, or used a token plus separate counts.
- Round 4 delivered seven of eight. Manual review judged the displayed case conclusions supportable. The staging draft was correctly withheld for mixing a complete paired statement with other decision tokens. Round 5 focused on staging and target. Both displayed and passed factual and management review. These comprise usable evidence for all eight cases across the last full run and the focused recheck, not eight successes in a single final build run.

Selected actual responses:

- **Risk-averse.** The latest reply considered three additional machines because they led the evaluated set on both downside and expected profit. It noted four's extra upside while acknowledging weaker economics elsewhere. This corrected the earlier attempt's unsupported preference for zero machines.
- **Risk-taking and risk-neutral.** For the second workbook, both could favor four on expected profit. The risk-taking answer explicitly weighed two machines for stronger downside protection. The risk-neutral answer kept expected profit central while treating capacity and financing as checks. The difference rests on the stated objective and tolerance, not a preset preference for scale.
- **Capital-constrained.** The reply compared four machines' $696K mean and −$657K lower boundary with two's $645K and $583K. It asked finance to verify purchase or lease costs, repayment, installation, ongoing costs and working capital before concluding that a plan was affordable.
- **Sensitivity.** Sales demand growth's $528K endpoint spread led information gathering. The reply asked for order patterns, forecasts and pipeline conversion and proposed a monitored reevaluation.
- **Staging.** The focused answer kept four and five machine results correctly attributed and advised checking supplier terms, lead times, operating constraints and fresh evaluation before each commitment.
- **Target.** The focused answer kept the 69% chance of attaining $500K and 31% below it tied to the original decision. It separated that probability from expected profit and downside.
- **No context.** The reply conditionally separated three machines' higher expected outcome and stronger downside boundary from four's additional upside. It gave demand and pricing validation as practical follow-up.

The polished replies add useful original management guidance, particularly around financing and the cost of waiting. Several still repeat outcome direction or suggest broad monitoring without a precise threshold. The guard can withhold malformed or mixed-attribution outputs and cannot prove all free-form conclusions. No owner example beyond the recorded risk-averse question and previous staging and target failures was supplied.

Thirty-four live requests completed without retries. Receipts recorded 48,859 input and 7,746 output tokens, 2.146–4.177 seconds, and estimated cost of $0.009996 using configured rates. Exact bodies and actual raw and displayed replies are in the local `.artifacts/simulation-phase52a/insights-first-round1` through `insights-first-round5` files. Edge live checks exercised desktop and touch-width cases, verified PDF advice and Management Actions, and cleared stale advice after edits. Full suite 165 passed and one skipped. Simulation build passed.

To restart, from `prototypes/scenario-coach` run `npx vite --config simulation-review/vite.config.js --port 46408 --strictPort` with `SIMULATION_LOCAL_AI=1` and the inherited authorized development credential. Open either teaching project and select **Decision Advisor → Generate Advisor considerations**. No deployment or changes to other Coaches.
