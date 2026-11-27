# Phase 5B.1 Advisor optimization and De-risking layout

Continues local Simulation commit `83bd5cf` under [Issue #26](https://github.com/xiaominy2025/gpttutor-frontend/issues/26), using the Engent Labs Development and Deployment Playbook v2.3. No Alpha or Production activity.

## Panel layout

The two open De-risking panels stretch to the natural height of the taller section in the established desktop workspace grid. The shorter panel centers its content in the available space. The dial, chart, reset control and confidence behavior are unchanged. Below the existing 811 px desktop breakpoint, the panels stack and size to their own contents. Edge checked alignment to within one CSS pixel at 1,440 px, natural stacked heights at 390 px, and collapse back to the headings.

## Prompt and guard

The prompt retains Scenario’s Objectives, Analysis and Human Judgment sequence and the established provider client. It leads with a conditional answer to the user’s question, limits the response to one useful quantified trade-off and asks for a practical monitoring signal and feasibility check. Calculated comparison directions relative to the original decision are made explicit in the provider evidence. Sensitivity shows separate workbook endpoint evaluations, with validated reference names for their values.

The old eight-occurrence limit rejected the factual risk-averse draft for repeating an otherwise valid reference. It is replaced by a concision instruction. The guard still checks every token against the active evidence. Spelled-out financial amounts and machine counts remain blocked to avoid accepting unchecked values. The prompt shows how to use references even in the opening sentence. Narrow disclaimer handling accepts harmless negations while retaining positive-claim restrictions. The guard also rejects malformed paragraphs, known kinds of sensitivity conflation, and the demonstrated patterns for reversed directions or absolute values presented as deltas. Free-form interpretation still requires review.

## Evaluation

The historical baseline passed 1 of 6. It provided a correct open-ended comparison, and a withheld risk-averse draft correctly identified three machines as the cautious candidate. Other weaknesses included unsupported sensitivity references, unchecked spelled-out counts and weak communication in some cases.

- First refinement completed six requests and passed 2 of 6 at that point. The staged-investment response was the strongest. It correctly compared two versus four machines, with expected profit change of $645K versus $696K and central 90% lower outcomes of $583K versus −$657K. It proposed monitoring order backlog and realized demand, and checking supplier lead times, order sizes and the cost of waiting before staging. The growth draft passed the guard then, but repeated its opening and presented an absolute mean as if it were the increase. The final guard rejects that draft. The risk-averse and no-context drafts incorrectly implied that moving from three to four raised expected profit. The target draft was useful and scoped its probability to the original decision. The sensitivity draft correctly distinguished workbook endpoints from simulation results, but was blocked by the then-current disclaimer rule.
- The second refinement dispatched three requests from the actual Edge workspace before an incomplete third provider response stopped the batch. All three were withheld by that version of the guard. The risk-averse draft gave a direct, factually supported conditional answer. It preferred three over four for downside protection and correctly identified four’s lower mean and higher upper boundary. The old reference limit withheld it. A local replay accepts it with the final guard. The no-context draft mixed a correct numerical comparison with a reversed implication. The final guard rejects that observed wording.
- The third refinement dispatched one request through the Edge workspace. The server returned 503 without a verifiable completed provider response or token usage. No retry was made and the remaining cases were not dispatched. The final prompt has no completed live cycle. Six-of-six live acceptance remains open.

There were 10 additional dispatch attempts. The nine metered responses used 12,064 input tokens and 2,752 output tokens at a combined estimated cost of $0.002889. Metered latency ranged from 2.214 to 4.941 seconds. The unmetered attempt returned after 3.393 seconds. Its token usage and cost are unknown. No automatic retries took place.

Actual raw outputs, guard decisions, exact reviewed payloads and per-case receipts are retained under `.artifacts/simulation-phase52a` as `phase5b1-refined-actual-evaluation.json`, `phase5b1-cycle2-actual-evaluation.json`, `phase5b1-cycle3-actual-evaluation.json` and their exact outgoing manifests. The baseline record remains `phase5b1-actual-evaluation.json`.

## Browser evidence and local launch

Edge replayed previously recorded provider drafts using the exact risk-aversion and staged-investment prompts. Desktop and mobile checks verified response rendering, loading, error and stale-response handling, preservation of user-authored Management Actions and matching PDF advice. The provider-free fallback also passed. Screenshots are `phase5b1-derisk-desktop.png`, `phase5b1-derisk-mobile.png`, `phase5b1-risk-averse-replay.png` and `phase5b1-staged-mobile-replay.png`.

From `prototypes/scenario-coach` use the existing local launch. The provider is opt-in and reads the inherited authorized development credential on the server.

```powershell
$env:SIMULATION_LOCAL_AI = '1'
npx vite --config simulation-review/vite.config.js --port 46388 --strictPort
```

Open `http://127.0.0.1:46388/simulation-review.html`. Leave the variable unset for provider-free review. The full suite passed 164 tests with one skipped. Six focused Advisor tests and the Simulation build passed after the final guard change. No other Coach or analytical engine changed.
