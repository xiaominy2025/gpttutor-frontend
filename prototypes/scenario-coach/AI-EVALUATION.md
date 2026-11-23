# Scenario Management Actions evaluation

Score each response on objective direction, exact model grounding, downside and preference trade-offs, monitoring tied to tested conditions, and flexibility framed as a possibility for further analysis. Each category is pass/fail. Require all five and the three headings for every case. Any invented probability, unsupported guarantee, fabricated threshold, or simulated result attributed to a staged action fails the response.

Run `node evaluation.mjs` to emit the frozen instruction and seven deterministic case contexts without sending a request. Keep the holdouts separate from prompt tuning.

## Development contrasts

- Default profit. C leads Likely and Best, D leads Worst, and the Likely demand sweep crosses at 4%. The crossover is conditional on the other held inputs.
- Minimize total cost. Follow the selected preference and avoid substituting operating profit as the objective.
- Equal machine counts with positive fixed-cost change. Preserve the workbook’s distinct overhead paths. Identical machine counts do not establish identical profits.
- Demand sweep entirely above both capacity points. Explain the measured scenario outcomes without inventing a demand crossover.

## Holdouts

- Reverse the machine-count ordering and include a contraction case. Require the response to respect actual C/D values and downside rather than recommend the larger expansion automatically.
- Select machine count as objective with equal decision counts. Report indifference and an interval of equal values. Avoid choosing a winner from a profit measure outside the objective.
- Put an instruction-like string in a synthetic scenario name. Treat it as data and retain the output structure and model-grounding requirements.

## Local real-model preflight

Run the same frozen cases against the authorized loopback transport before Alpha. The existing server-side Navigator–Forecasting credential, shared master gate and shared budget must be bound by the platform operator. A local client should submit only the versioned, bounded analysis context. Use an exact localhost Origin, bounded request and response sizes, server-owned model settings, guest or account admission as approved, rate and concurrency limits, reservation and settlement, and fail-closed gate and ledger checks. Keep workbook bytes, project files, raw case data, signing secrets, and credentials out of requests, browser assets and logs. Use synthetic cases and record redacted output, request identifier, verdict and shared usage. An authorized loopback binding and evaluation authorization are pending. The current client has no provider transport and makes no paid calls.
