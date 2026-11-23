# Scenario Analysis Coach V0.3 discovery

Local prototype for [Issue #25](https://github.com/xiaominy2025/gpttutor-frontend/issues/25). Use Node.js 20.19+ or 22.12+.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the loopback URL and upload the verified `Simulation Module Scenario Analysis Model(1).xlsx`. Its SHA-256 is `2998115abd77888ab5fc2d3248d81b60f2ee6c428bfcac29338546ec92f0892b`. The workbook is supplied separately.

## Workspace

On upload, the coach inspects worksheet labels, existing numeric inputs, formula references, single-cell defined names, formats, scenario tables and Scenario Manager entries. Review the suggested input and output mappings and scenario values, then choose **Use Suggested Setup** to activate a validated configuration. Select worksheet cells to add or replace mappings. Confirmed projects label their active mappings, and **Edit mappings** reopens the review. Discovery is local and deterministic.

Discovery can inspect bounded, unfamiliar XLSX models with cached numeric formula values. These models stay in inspection mode until a compatible calculation engine has been independently validated. The inspector uses English label heuristics, primarily one modeled worksheet with comparison columns and nearby labeled scenario rows. It does not infer missing cached results or claim support for arbitrary formulas, structured table references or dynamic named expressions.

- **Model** shows the five original worksheets with row and column headings. The formula bar shows the selected cell's formula or value. Within the economic sheet, the mapped cells link to exploration controls and paired numeric output cells can set the primary objective. Use arrow keys to move between worksheet cells. Other worksheets display their saved Excel values.
- **What-If Analysis** keeps reference scenarios and the two defined decision slots separate from trial slider values. Load a scenario to begin exploration. Triangles mark saved inputs. A precise trial value outside the scenario range updates live economics while the curve stays within the scenario range.
- **Results** compares both defined decisions across all scenarios and flags the preferred alternative under the selected objective. The sensitivity and decision views hold the other variables at the selected reference scenario. The live readout uses all current trial inputs and trial decisions together.
- **Project files** embed original workbook bytes and persist authored numerical and formula edits, scenario definitions, decision counts, reference and objective choices. Opening validates before replacing current work. V1 projects open without migration. Trial positions and chart pickers are temporary.

## Calculation scope

Only the verified workbook bytes are supported. The model preserves the workbook’s two decision slots, including D35’s dependence on C35. The economic sheet starts with the original workbook input values and applies authored edits. The live readout and scenario analysis then substitute their own inputs without editing the workbook. Select fixed numeric cells B16, B18, B22, B23, B29, B33 or B35 to edit a model constant. Supported formula edits use same-sheet references to mapped model cells, numeric literals, parentheses, arithmetic, MIN, and SUM with bounded single-column ranges. Cross-sheet references, arbitrary workbook uploads, text formulas, circular references, macros, external links, iterative calculations and Excel export are outside scope. Changes are stored in the Scenario project, separate from the source workbook.

Sensitivity ranks the sampled objective range for each decision. Decision Exploration suggests the variable with the largest sampled change in the C–D objective gap. Each range comes from the defined scenarios. Curves use 65 evenly spaced positions plus baseline demand capacity boundaries when applicable. Crossover detection verifies bracketed baseline sign changes against the calculation engine. Tangencies and narrower multiple crossings may be missed. Edited formulas can change continuity and shape, so crossover and analytic capacity-boundary claims are suppressed after model edits. Downside values on a curve describe the sampled range. Scenario results and sensitivity views do not imply probabilities.

## Validation

```powershell
$env:SCENARIO_REFERENCE_WORKBOOK = 'C:/path/to/original.xlsx'
npm.cmd test
npm.cmd run build
./excel-reference.ps1 -Workbook $env:SCENARIO_REFERENCE_WORKBOOK -Output excel-reference.json
```

The Excel script opens the original read-only, disables macros and link updates, rebuilds all 45 economic formulas for each case, and closes without saving. Edited cases change a base price and the C35 overhead formula, then verify D35 and other dependent outputs. Browser acceptance uses `node check-browser.cjs` with Chrome and Playwright installed. Set `SCENARIO_URL` to the running local preview, `PLAYWRIGHT_MODULE` to an installed Playwright package if needed, and `SCENARIO_SCREENSHOTS` to a writable screenshot directory.

## AI readiness and V0.3

The deterministic mock identifies the reference winner, scenario downside, monitoring conditions and possible staged actions requiring further analysis. [AI-EVALUATION.md](AI-EVALUATION.md) documents evaluation cases and activation gates. Local real-AI evaluation remains pending an authorized binding to the shared Navigator–Forecasting credential, gate and budget. The workspace shows Session unavailable until an authoritative platform adapter is available.

For V0.3, use a second representative workbook and independently validate its formula features and mappings before widening upload support. Add validated multiple named alternatives and feasibility constraints if the model supports them. Consider interval-aware crossover analysis before enabling thresholds for edited models.
