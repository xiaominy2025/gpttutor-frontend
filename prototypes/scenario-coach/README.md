# Scenario Analysis Coach V0.34

Local prototype for [Issue #25](https://github.com/xiaominy2025/gpttutor-frontend/issues/25). Use Node.js 20.19+ or 22.12+.

```powershell
npm.cmd ci
npm.cmd run dev
```

Upload either verified reference workbook, or inspect another bounded XLSX model. The Coach parses the workbook in the browser. Discovery suggests worksheet-qualified references for variables, scenario names and values, decision inputs and outputs. Review the three mapping tables before choosing **Use Suggested Setup**. Select individual cells, use Shift+Click to select a rectangle, or Ctrl+Click to pick individual cells. Apply the selected mapping, review the resolved values, then confirm the setup.

The model panel edits workbook source data independently from trial scenarios. Select a cell for its value or formula. Numeric, text, blank and supported formula edits recalculate before being applied. In configuration, displayed values and labels resolve from workbook references. A formula-derived variable is shown as a calculated indicator and has no override slider. A numerical decision can use one shared output or a separate output slot for each workbook comparison column. Trial values are temporary and do not modify the workbook. The working V0.2 is preserved on `codex/scenario-v02-checkpoint`, commit `6db9e05`. Existing version 1 projects reopen in their original workspace.

The configuration tables use a balanced desktop split and scroll internally when the mapped columns exceed it. Use **Edit Mappings** to select a mapping or a scenario header, then select its Excel cell or contiguous range. Use Shift-click or drag in either grid. A valid single mapping applies immediately. A batch shows one preview and applies together. Press Escape to clear the selection. **Undo mapping change** restores the last configuration change during the session. Label/input pairing looks for a nearby text/numeric pair supported by formula dependencies. Existing counterparts stay in place unless the user accepts a suggested replacement. Row and column removal affects configuration only.

Map the controllable Excel inputs that together define one proposed decision, then map one cell per economic output and confirm the configuration. Benchmark calculations stay in Excel. Temporary trial values remain available in What-If Analysis. The Decision Exploration tab directs the user there while the comparison view is deferred.

The Economic Model opens in **Read / Select**. Enable **Correct Model** to make supported edits. Mapping and correction modes are mutually exclusive. Undo restores the last correction during the session. Applied corrections mark confirmed analysis stale until it is refreshed. Save/Open continues to recalculate from the restored workbook, corrections, and configuration.

## Calculation compatibility

Paired-mapping suggestions use nearby workbook cells, their types, and formula references for variable, decision, and output mappings. Accept applies the suggested counterpart with the explicit selection. Decline keeps the explicit selection and leaves only the unresolved counterpart highlighted. Batches present one preview, and Undo restores the complete mapping operation. If the workbook supports multiple plausible matches, map the counterpart manually.

The desktop divider can be dragged or moved with the arrow keys. Correct Model opens with approximately 75% of the workspace and restores the earlier split when it closes. Cell edits are staged until **Confirm Model Corrections**. Clicking the active pencil with pending corrections offers confirmation, discard, and continuation. An invalid formula leaves the draft in place. Confirmed edits that invalidate a mapping require configuration review before analysis can run again.

The generalized evaluator resolves worksheet-qualified references, single-cell names, arithmetic, concatenation, MIN and SUM, and bounded ranges. It detects unsupported formula syntax, unknown worksheets, circular or overly deep dependencies, unsupported array/shared/data-table formulas, external workbook links, connections, and iterative calculation. Users can inspect a workbook even when calculation is unavailable. Before analysis the evaluator checks source formula results against the workbook's saved Excel caches. A match on a new workbook should be followed by independent desktop Excel checks across edited inputs before relying on scenario results for decisions.

Comparisons and sweeps run only on confirmed mappings. Sweeps hold other inputs at the selected reference scenario and use sampled objective ranges or decision-gap changes. The new workspace reports sampled preference-reversal brackets for two alternatives, which can miss narrower or touching crossings. It does not interpolate exact thresholds from arbitrary formulas. The verified default demand case changes preference near 0.04. Formula-derived indicators are calculated for all scenario-decision combinations. Worksheets are displayed within a bounded visible editing area.

## Project files and exports

New/Open/Save follows the local file toolbar convention. Version 3 projects embed the original workbook, source edits, worksheet-qualified mappings, and reference scenario. Multi-alternative version 2 projects require a proposed-decision choice on open. A single alternative whose value sources already point to its model inputs can migrate automatically to review. Migrated copies retain the original mappings and use current workbook values for proposed inputs. Version 1 projects retain their legacy workspace. Opening reruns the calculation from restored inputs.

**Export Excel Model** downloads the edited workbook with original worksheets and formulas. **Export Complete Analysis** adds Scenario Results and Sensitivity Analysis for a proposed decision. Excel chart objects are outside the current export subset. The original input file is never overwritten. Virtual results views and project saves do not add worksheets to the source model.

## Validation

Set `SCENARIO_REFERENCE_WORKBOOK` and `SCENARIO_SECOND_WORKBOOK` to the private paths for the original Capital Planning model and `Scenarion analysis.xlsx`. The second reference SHA-256 is `227837ebb1140fddb7e7e0d8308d5e249bb7ba53702f407982ff11f59d84ca37`. The exact input workbook files are not in source control.

```powershell
npm.cmd test
npm.cmd run build
./excel-reference.ps1 -Workbook $env:SCENARIO_REFERENCE_WORKBOOK -Output excel-reference.json
./excel-reference.ps1 -Workbook $env:SCENARIO_SECOND_WORKBOOK -SecondReference -Output excel-reference-second.json
```

From a running Vite dev instance, `node check-compatible.cjs` compares both source workbooks against Excel-recalculated fixtures. `node check-mapped.cjs` tests the mapped desktop and mobile workflows. `node check-browser.cjs` tests legacy project behavior. Set `SCENARIO_URL` to the local dev origin and `PLAYWRIGHT_MODULE` to a local Playwright installation if needed. An optional `SCENARIO_EXPORT_TEST_DIR` captures the browser-generated Excel files and screenshots for inspection.

Desktop Excel independently rebuilt 20 cases per reference model, including edited price and overhead, multiple decision values, endpoints and preference reversals. The generalized evaluator matched all 1,800 formula cells, including the D35–C35 dependency in both models. The two model exports and two complete exports opened and recalculated in desktop Excel with the expected formulas, values and worksheet counts.

## AI readiness and V0.4

Management Actions uses a deterministic mock. [AI evaluation cases](AI-EVALUATION.md) remain local. An explicitly authorized localhost binding to the existing shared Navigator–Forecasting credential, gate and budget is still required before real-AI evaluation. The workspace shows Session unavailable until an authoritative platform adapter is supplied.

For V0.4, validate another real workbook with cross-sheet formulas and more than two meaningful decision alternatives against desktop Excel. Expand formula support only where independent parity supports it. Evaluate interval-aware thresholds and native Excel charts as separate additions.
