# Simulation Coach Phase 1

> Historical review. For the working simulation and current instructions, see [Phase 2 acceptance](PHASE-2.md).

Local review under [Issue #26](https://github.com/xiaominy2025/gpttutor-frontend/issues/26). Baseline `a474965ac094d9e58424aec1262879f59bb8c322`, Scenario V0.93 Alpha. Platform direction follows [Playbook v2.3](https://github.com/xiaominy2025/gpttutor-frontend/blob/main/docs/ENGENTLABS_DEVELOPMENT_DEPLOYMENT_PLAYBOOK.md).

## Review locally

From `prototypes/scenario-coach` run:

```sh
npm ci
npx vite --config simulation-review/vite.config.js
```

Open `http://127.0.0.1:5173/simulation-review.html` and upload an ordinary formula-bearing XLSX, such as the Scenario Analysis model from the Simulation Module. Review the workbook mappings, select the primary output and confirm the configuration. Reviewers can change worksheet mappings and apply and confirm corrections using the Scenario controls. The original file is read-only. The prototype keeps its configuration and corrections in memory until the page is reloaded or the workbook is replaced.

The development page `/simulation-review/benchmark.html` runs a provider-free comparison. Build the isolated review entry using `npx vite build --config simulation-review/vite.config.js --base=./`. Run `npm test` for the preserved Scenario regression suite and focused distribution validation tests.

## Configuration and source reuse

- **Import and correction.** The review entry calls Scenario’s `workbook.js::readWorkbook`, `discovery.js::discover` and `proposed-decision.js::proposedMapping`. It uses the same sizing limit, parser, source cache checks and correction lifecycle. `workbook-state.js::checkWorkbook` produces an edited sheet snapshot and a deterministic engine for the current model.
- **Mapping and viewer.** The review entry reuses `MappedWorkspace.jsx` and `Configuration.jsx`. An optional configuration-only composition omits Scenario columns and analytical panels, while keeping the worksheet grid, mapping review, input uniqueness and correction controls. The Scenario entry keeps its existing mode. Editable numeric cells can serve as uncertainty or decision inputs. Calculated indicators must be mapped as outputs. Numeric economic outputs stay separate and have one primary measure. Confirmed workbook corrections require reconfirmation of the model mapping and distributions.
- **Distributions.** Rows show the worksheet address and current reference value. Triangular is the initial family and all parameter inputs start blank. A row is confirmed only through its explicit button. Editing a parameter or switching family clears that row’s confirmation. Changing the mapping or confirmed workbook edits resets the parameter review. The prototype accepts underlying workbook units, with a visible percentage example. Parameter confirmation never writes to the workbook.
- **Validation.** Triangular requires finite minimum, most likely and maximum, with `minimum ≤ mostLikely ≤ maximum`, `minimum < maximum` and a finite span. The mode may equal either endpoint. Normal requires a finite signed mean and finite strictly positive standard deviation. Missing, out-of-range and nonfinite entries fail validation. Economic feasibility limits and units for distribution parameters remain under review. No Solver import conversion is implemented.
- **AI-light.** The local entry imports the shared visual header only. It uses no Advisor route, account backend or quota service. If later approved, hosted work will bind to the existing environment-specific quota-only Type C contract with Homepage. The local analytical workflow uses no provider.

## Proposed simulation data boundary

These shapes are for review. The configuration prototype does not create run jobs or persist them.

```ts
type CellRef = { sheet: string; cell: string };
type Distribution =
  | { kind: 'triangular'; parameters: { minimum: number; mode: number; maximum: number } }
  | { kind: 'normal'; parameters: { mean: number; standardDeviation: number } };

type ConfirmedConfiguration = {
  modelRevision: string; // Workbook + confirmed corrections
  mappingRevision: string;
  uncertainties: { input: CellRef; distribution: Distribution }[];
  decisionInputs: CellRef[];
  outputs: { id: string; cell: CellRef; unit: string; primary: boolean }[];
};

type RunRequest = {
  id: string;
  configuration: ConfirmedConfiguration;
  alternatives: { id: string; overrides: { input: CellRef; value: number }[] }[];
  samplingPlanId: string; // Exact settings deferred to design review
};

type OutcomeSeries = {
  alternativeId: string;
  outputId: string;
  values: Float64Array;
  validity: Uint8Array; // Corresponds to draw index until invalid-result policy is agreed
};

type SimulationResult = {
  runId: string;
  modelRevision: string;
  mappingRevision: string;
  attemptedDraws: number;
  series: OutcomeSeries[];
  errorCounts: { code: string; count: number }[];
};

type ResultsView = {
  outputId: string;
  alternativeId: string;
  coverage: number;
  target?: { value: number; direction: 'atLeast' | 'atMost' };
};
```

Initialize a Worker once with a serializable snapshot of validated sheets and confirmed corrections. Compile inside the Worker because the engine contains functions. Keep parser and cached-workbook verification on the main thread initially because the current parser uses browser DOMParser. Measure the cost of structured cloning before changing that split. Use a unique run ID and revision checks to discard stale completions. Decide whether cancellation should terminate and recreate the Worker or stop cooperatively between chunks. The benchmark measures fresh-worker feasibility and does not implement that lifecycle.

Keep reference and What-If inputs in the workbook workspace. Worker overrides are per evaluation. Retain decision and draw identities if paired comparisons or sensitivity later require them. Build a sorted view of each valid output series once per completed run and retain the original draw ordering. Calculate central percentile bounds and objective counts from stored outcomes; coverage and target edits do not trigger recalculation. Keep display settings separate from run provenance. Before implementation, specify the invalid-result denominator rule and whether results will store raw trials, compact summaries or both.

## Results and decision comparison design

The interactive preview uses three fixed example alternatives at zero, two and five machines. Its confidence control updates both chart bands and the comparison table. Target edits update the empirical share at or beyond the selected boundary. For review it includes equality and uses linearly interpolated empirical percentiles. The panel labels the input as percentile coverage conditional on the model assumptions. Display settings, percentile convention and default coverage are provisional.

The **outcome distribution** pairs an expected-outcome value, central range and achievement percentage with a histogram and markers for the mean and target. The **decision comparison** uses actual, unevenly spaced decision values on the horizontal axis, an expected-outcome line with markers and a central percentile band. The target appears on the same economic scale. The table provides the exact values for each evaluated alternative. Connecting lines aid comparison and do not recommend an optimum.

Keep the conceptual separation of Scenario’s `SensitivityPanel.jsx` and `DeRisking.jsx`. Rank correlation is an inexpensive option for monotonic effects and can miss nonmonotonic effects. Regression with rank-transformed inputs can screen multiple drivers but inherits model and collinearity limits. Variance-based methods may give richer information about interactions but require more evaluations and presuppose a dependence treatment. Compare methods on independently defined monotonic and nonmonotonic fixtures after the sampling and dependence design is agreed.

## Decisions for owner review

1. Keep direct values as the first parameter entry path, or support references to mapped workbook cells as well? Should a workbook formatted as percent accept displayed percentages directly, or keep underlying numeric units?
2. Confirm how to handle economically impossible Normal draws and failed workbook trials, including the denominator and whether outputs can remain valid independently.
3. Confirm reproducibility requirements, cancellation behavior, storage of trial data and whether the first release supports paired draws across alternatives. Correlation treatment remains open.
4. Review the central coverage label, default and interpolation convention, along with target equality and direction. Confirm the decision-chart treatment of discrete alternatives.
5. Confirm the first comparison scope for one decision variable and the evidence needed to choose sensitivity methodology. Set sample-count limits after tests with representative user models and devices.


## Larger-model and Worker findings

Headless Edge 157 on the same Windows laptop used for Phase 0 (Intel Core Ultra 7 155H). The reproducible fixtures model capped output, margin and cross-sheet business-unit aggregation on six synthetic sheets. They contain 256 and 2,506 formulas. The harness validates each output against an independent arithmetic calculation over 20 deterministic inputs. Each case compiles the engine, warms it with 30 evaluations, then measures. The Worker wall time includes fresh Worker startup, cloning the parsed sheets, compilation, warm-up and result delivery. Main-thread timer delay is the largest excess over a 20 ms interval.

| Formulas | Evaluations | Main wall | Worker wall | Main timer delay | Worker timer delay |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 256 | 100 | 36.8 ms | 86.7 ms | 18.6 ms | 1.1 ms |
| 256 | 1,000 | 193.7 ms | 198.3 ms | 174.3 ms | 2.0 ms |
| 2,506 | 100 | 242.3 ms | 271.8 ms | 222.8 ms | 1.7 ms |
| 2,506 | 1,000 | 1,946.7 ms | 2,268.9 ms | 1,928.2 ms | 5.8 ms |

The largest case spent 1,877.7 ms recalculating on the main thread and 2,134.5 ms in the Worker. Compilation was 1.8–12.6 ms across these cases. Fresh Worker overhead is visible for small jobs. For larger jobs, a Worker preserved timer responsiveness even when wall time increased. Keep the existing engine for the next spike and measure one Worker reused across runs before considering dependency-aware changes. The benchmark begins with synthetic, parsed sheets. It does not measure larger XLSX parsing, rendering, peak memory, concurrent jobs, cancellation or low-end devices. The independent comparison passed on both execution paths. These workloads are illustrative, and no product limit follows from this single pass.

## Verification and handoff

The isolated review build and standard Scenario Alpha build passed. The full local Scenario test command ran 127 cases with 126 passed, one existing skip, and no failures. Focused Edge checks exercised real XLSX upload, primary-output selection, blank and valid triangular and Normal inputs, edit invalidation, workbook value preservation, Scenario worksheet correction and reconfirmation, a 390 px layout, and reactive coverage and target controls. All observed application requests stayed on loopback, with no API calls. Phase 0’s detailed assessment and reproduction files were retained and Phase 1’s browser outputs were recorded separately. No deployment, cloud changes or paid AI calls. Stop here for owner review.
