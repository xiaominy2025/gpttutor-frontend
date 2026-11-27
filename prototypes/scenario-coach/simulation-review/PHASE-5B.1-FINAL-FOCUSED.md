# Final focused local Simulation Advisor refinement

Reviewed against canonical Engent Labs Playbook v2.5. The starting commit was `da8c9fe`. No Alpha or Production deployment.

## Findings and corrections

The earlier target response reached the shared provider parser as invalid text despite the strict JSON schema request. It included extra fields, control-like text and a second draft. The application correctly withheld it. The historical capture did not preserve individual provider output-item metadata, so it cannot distinguish one malformed text part from multiple parts joined by the client. The focused change requests exactly one object with three plain-text fields and reduces the target prose burden by rendering a verified statement from the original decision’s threshold and complementary probabilities. Strict JSON parsing remains. All new target responses in this refinement returned one completed assistant message with one output-text part.

The staged response had separately valid tokens for economic outcomes and machine counts, but tied four-machine outcomes to five machines in prose. The engine now identifies both original and selected rows in the provider evidence. The response can insert a single deterministic comparison of their decisions, expected outcomes and empirical range at the Group 3 coverage. That statement is withheld when the current selection lacks a completed distinct comparison. The guard rejects mixing it with a separate token-based decision comparison, inconsistent decision-to-outcome references, and categorical claims that staging is feasible. The model supplies the staged feasibility considerations and monitoring plan. A staging proposal remains a separate decision to evaluate.

The prompt, response shape, model and provider mechanism remain scoped to the current local integration. Local single-concurrency and request-ID replay protection remain. The previous 12-request session cap was removed in line with v2.5. No new financial gate, credential integration or provider retry was added.

## Actual live acceptance

Both teaching projects and the six established management prompts ran through the local Edge workspace. The first pass displayed four of six. The full follow-up displayed all six. Manual review of the full follow-up found one overstated staging feasibility claim and redundant target probabilities. A subsequent live recheck validated the two task-specific corrections. The four other cases were carried forward from the full follow-up.

- **No context.** The Advisor offered three machines for expected profit ($842K) and four for upside ($1.34M versus $1.05M), with the weaker lower result at four. It recommended comparing both with cash-flow tolerance and monitoring realized demand and costs.
- **Risk aversion.** It conditionally preferred three machines for downside protection. At 90% central coverage, the lower outcome was $135K at three versus −$598K at four. It recognized the upside opportunity at four and called for affordability and loss-tolerance checks.
- **Growth.** It distinguished four machines' higher expected profit ($696K versus $180K) from five machines' higher upper result ($1.45M versus $1.28M). It reported the respective adverse lower outcomes and suggested setting loss tolerance and monitoring operating results.
- **Sensitivity.** It identified sales demand growth's $528K endpoint spread, described it as a one-input workbook comparison and proposed validating forecasts and order patterns before revisiting the decision.
- **Staged investment.** The final reply made staging conditional on supplier, timing and operating constraints. Its grounded comparison correctly kept four machines' $696K expected outcome and −$657K to $1.28M range separate from five machines' $180K and −$1.40M to $1.45M range. It suggested sales orders, utilization, lead times and a reviewed commitment before expanding.
- **Economic target.** The final reply reported once that the original decision has a 69% simulated chance of reaching or exceeding $500K and 31% below it. It explained why leadership should read attainment with the outcome range and expected profit.

Fourteen requests completed across the three runs. They used 22,702 input tokens and 2,439 output tokens. Latency was 1.963–3.012 seconds and the estimated total was $0.004063 at configured provider rates. No retries or unsupported data. Exact reviewed bodies, actual raw and rendered outputs, provider response-shape metadata and receipts are retained locally in `phase5b1-cycle12` through `phase5b1-cycle14` artifacts.

Edge displayed actual advice in desktop and 390 px viewports. The desktop risk case and final mobile staging and target cases verified PDF text parity, unchanged user-authored Management Actions and stale-advice removal after editing context. Malformed replies are still withheld. Structured output and targeted checks reduce the observed failures. They do not prove correctness for arbitrary future user context or provider variations.

## Local handoff

[Open the live-enabled preview](http://127.0.0.1:46401/simulation-review.html). Open either saved teaching project and choose **Decision Advisor → Generate Advisor considerations**. To restart, from `prototypes/scenario-coach` run `npx vite --config simulation-review/vite.config.js --port 46401 --strictPort` with `SIMULATION_LOCAL_AI=1` and the existing server-side development credential. The full test suite reported 165 passed and one skipped. The Simulation build passed.
