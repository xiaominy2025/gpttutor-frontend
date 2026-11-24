# Scenario Analysis Coach V0.7

Local prototype for [Issue #25](https://github.com/xiaominy2025/gpttutor-frontend/issues/25). Use Node.js 20.19+ or 22.12+.

```powershell
npm.cmd ci
npm.cmd run dev
```

Upload either verified reference workbook or inspect another bounded XLSX model. The Coach parses the workbook in the browser and suggests worksheet-qualified references for variables, scenarios, decision inputs, and outputs. A sole valid output becomes primary automatically. For multiple outputs, review the primary selection before confirming.

The model panel edits workbook source data independently from trial scenarios. Select a cell for its value or formula. Numeric, text, blank and supported formula edits recalculate before being applied. In configuration, displayed values and labels resolve from workbook references. A formula-derived variable is shown as a calculated indicator and has no override slider. A numerical decision can use one shared output or a separate output slot for each workbook comparison column. Trial values are temporary and do not modify the workbook. The working V0.2 is preserved on `codex/scenario-v02-checkpoint`, commit `6db9e05`. Existing version 1 projects reopen in their original workspace.

The configuration tables use a balanced desktop split and scroll internally when the mapped columns exceed it. Click a mapping or a scenario header in **Analysis Configuration**, then select its Excel cell or contiguous range. Use Shift-click or drag in either grid. A valid single mapping applies immediately. A batch shows one preview and applies together. Press Escape to clear the selection. **Undo mapping change** restores the last configuration change during the session. Label/input pairing looks for a nearby text/numeric pair supported by formula dependencies. Existing counterparts stay in place unless the user accepts a suggested replacement. Row and column removal affects configuration only.

Map the controllable Excel inputs that together define the original decision, then map one cell per economic output and confirm the configuration. The optional **De-risking Analysis** toolbar opens both decision panels when hidden and closes both when either is visible.

What-If Analysis and Decision Alternatives are visible and collapsed before confirmation. Successful confirmation opens What-If Analysis, Scenario Results, and Sensitivity Analysis, and collapses Analysis Configuration, Data & Model, Decision Alternatives, and De-risking Analysis. Toolbar buttons and panel headers control the same linked groups. Draft mappings and corrections keep the Economic Model group open. Open Decision Advisor to review deterministic Discover Insights and request an AI-assisted Management Perspective. The panel does not generate automatically. Your Management Actions is saved locally with the project and included in Complete Analysis export. AI requests exclude these notes. See [Decision Advisor V0.67](DECISION-ADVISOR.md) for context, live integration and evaluation. Reset restores the confirmed workbook inputs. Sliders temporarily override uncertainties while decision inputs stay fixed. Scenario colors identify complete scenarios on the outcome bars and scenario input positions on the sensitivity curve. The latter are one-variable evaluations with the other trial assumptions held fixed.

The static tornado chart ranks each variable's sampled primary-outcome spread with the other inputs held at confirmed workbook values. The dynamic curve holds those other variables at their current trial values. Slider movement selects the adjusted variable. Clicking a tornado row selects its curve and leaves the assumptions intact. A sweep uses up to 65 evenly spaced samples plus distinct scenario and in-range confirmed values. Workload limits apply, and sampled extrema and interpolated zero crossings are approximate. Complete Analysis XLSX retains its saved-scenario sensitivity report.

Analytical labels use compact formatting. Chart tooltips expose underlying values. Scenario Results uses a colored performance boundary only when one scenario matches the confirmed assumptions and objective direction is established for a recognized measure. Its scale can expand to include an out-of-range trial while preserving the scenario values.

De-risking Analysis compares one session-local alternative against the original decision. Scenario Comparison evaluates each complete scenario for both decisions. Sensitivity Curve Comparison varies only the highest-ranked uncertainty from the static tornado, with other uncertainties held at confirmed model values. Its Y-axis fits both plotted curves and zero. Opening De-risking Analysis focuses that group and preserves analytical state. Other groups can be reopened afterward. Decision dials support direct adjustment, keyboard arrows, and −/+ buttons. Edit the endpoints on the dial. Count decisions move in whole numbers, and continuous increments adjust to the range. A zero original value requires explicit endpoints. Alternative values and ranges live in the session, separate from project saves and workbook exports.

Click **Analysis Configuration** or **Data & Model** to activate editing there. The teal border identifies the active panel. Click elsewhere to exit editing. Pending cell corrections stay available when switching panels. Undo restores the last draft correction during the session. Confirmed corrections refresh the analysis automatically when mappings remain valid. A broken mapping reopens configuration review. A calculation failure suppresses the affected analysis and identifies the failing scenario. Save/Open recalculates from the restored workbook, corrections, and configuration.

## Calculation compatibility

Paired-mapping suggestions use nearby workbook cells, their types, and formula references for variable, decision, and output mappings. The explicit mapping applies first. Accepted suggestions apply in a separate operation that can be undone independently. Declined or ambiguous relationships remain highlighted for manual review.

The desktop divider can be dragged or moved with the arrow keys. Cell edits are staged until **Confirm Model Corrections**. Use **Discard corrections** to clear pending edits. An invalid formula leaves the draft in place. Confirmed edits that invalidate a mapping require configuration review before analysis can run again.

The generalized evaluator resolves worksheet-qualified references, single-cell names, arithmetic, concatenation, MIN and SUM, and bounded ranges. It detects unsupported formula syntax, unknown worksheets, circular or overly deep dependencies, unsupported array/shared/data-table formulas, external workbook links, connections, and iterative calculation. Users can inspect a workbook even when calculation is unavailable. Before analysis the evaluator checks source formula results against the workbook's saved Excel caches. A match on a new workbook should be followed by independent desktop Excel checks across edited inputs before relying on scenario results for decisions.

Comparisons and sweeps run only on confirmed mappings. Sweeps hold other inputs at the selected reference scenario and use sampled objective ranges or decision-gap changes. The new workspace reports sampled preference-reversal brackets for two alternatives, which can miss narrower or touching crossings. It does not interpolate exact thresholds from arbitrary formulas. The verified default demand case changes preference near 0.04. Formula-derived indicators are calculated for all scenario-decision combinations. Worksheets are displayed within a bounded visible editing area.

## Project files and exports

New/Open/Save follows the local file toolbar convention. Version 3 projects embed the original workbook, source edits, worksheet-qualified mappings, and reference scenario. Multi-alternative version 2 projects require a proposed-decision choice on open. A single alternative whose value sources already point to its model inputs can migrate automatically to review. Migrated copies retain the original mappings and use current workbook values for proposed inputs. Version 1 projects retain their legacy workspace. Opening reruns the calculation from restored inputs.

**Export Economic Model** downloads the edited workbook with original worksheets and formulas. **Export Complete Analysis** adds Scenario Results and Sensitivity Analysis for a proposed decision. Excel chart objects are outside the current export subset. The original input file is never overwritten. Virtual results views and project saves do not add worksheets to the source model.

## Validation

Set `SCENARIO_REFERENCE_WORKBOOK` and `SCENARIO_SECOND_WORKBOOK` to the private paths for the original Capital Planning model and `Scenarion analysis.xlsx`. The current revised second reference SHA-256 is `c47a6d41d0c3c3589880ffbe891ba96b32baeb43d670e20d98054da6750a5176`. The historical Phase A reference is `227837ebb1140fddb7e7e0d8308d5e249bb7ba53702f407982ff11f59d84ca37`. The exact input workbook files are not in source control.

```powershell
npm.cmd test
npm.cmd run build
./excel-reference.ps1 -Workbook $env:SCENARIO_REFERENCE_WORKBOOK -Output excel-reference.json
./excel-reference.ps1 -Workbook $env:SCENARIO_SECOND_WORKBOOK -SecondReference -Output excel-reference-second.json
```

From a running Vite dev instance, `node check-compatible.cjs` compares both source workbooks against Excel-recalculated fixtures. `node check-mapped.cjs` tests the mapped desktop and mobile workflows. `node check-browser.cjs` tests legacy project behavior. Set `SCENARIO_URL` to the local dev origin and `PLAYWRIGHT_MODULE` to a local Playwright installation if needed. An optional `SCENARIO_EXPORT_TEST_DIR` captures the browser-generated Excel files and screenshots for inspection.

Set `SCENARIO_WHAT_IF_FIXTURE` to a desktop Excel reference JSON to validate the browser's live outputs. The fixture contains `original` and `second` case arrays, with four slider `inputs` in row order and the three `outputs` in configured order for each case.

Set `SCENARIO_SENSITIVITY_FIXTURE` to independently recalculated Excel samples for `check-compatible.cjs`. Each workbook's case array specifies the swept `variable` index, the other current `inputs` in configured order, the sampled `x`, and the primary outcome `y`.

Set `SCENARIO_DECISION_FIXTURE` to the desktop Excel comparison JSON for the mapped browser checks. Its `original` and `second` arrays contain the machine count, complete scenario outcomes, and sampled demand/outcome pairs for both decisions.

Dynamic curve colors mark reliably ordered worst-to-reference and reference-to-best scenario input intervals. A plateau can stay green through the best scenario's input. Inconsistent or ambiguous ordering uses the neutral curve. Set `SCENARIO_CORRECTED_FIXTURE` to a JSON object with the revised scenario's Excel result under `original` and `second` to verify live correction against Excel during the mapped browser check.

Run `node check-layout.cjs before` against the V0.44 preview and `node check-layout.cjs after` against V0.45, using the same `SCENARIO_EXPORT_TEST_DIR` and workbook paths. The checks compare sensitivity geometry and analytical values at matched desktop settings and capture narrower desktop and mobile layouts.

Desktop Excel independently rebuilt 20 cases per reference model, including edited price and overhead, multiple decision values, endpoints and preference reversals. The generalized evaluator matched all 1,800 formula cells, including the D35–C35 dependency in both models. The two model exports and two complete exports opened and recalculated in desktop Excel with the expected formulas, values and worksheet counts.

## AI readiness and V0.4

[V0.7 Stage 1 context assessment](eval/V070-stage1.md) records the deterministic selection layer and review checkpoint. [V0.693 decision semantics review](eval/V0693.md) records calibration, live trials and the human-review preview. [V0.692 single-request reliability review](eval/V0692.md) records the comparison and live previews. [V0.691 two-step and workspace review](eval/V0691.md) records the independent experiments, local previews and browser captures. [V0.69 reasoning and editorial evaluation](eval/V069.md) records the experimental Advisor and project notes verification. [V0.68 Executive reliability evaluation](eval/V068.md) records the controlled trials and promotion decision. [V0.67 two-stage evaluation](eval/V067.md) documents the simulated references, paired live comparison and independent validation. The legacy workbook interface retains its deterministic mock. The mapped workspace uses the shared live integration when enabled on localhost. [Decision Advisor V0.67](DECISION-ADVISOR.md) documents that binding and its evaluation. The shared Engent Labs header shows Session unavailable until an authoritative platform adapter is supplied.

Mapping previews appear alongside the affected table on wider screens. On narrow screens they fit above or below the affected rows when space permits and scroll internally for longer batches. Scenario suggestions rely on recognizable workbook patterns. Ambiguous relationships remain available for manual confirmation.
