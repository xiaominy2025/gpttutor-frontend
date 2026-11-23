# Scenario Analysis Coach V1

Local prototype for [Issue #25](https://github.com/xiaominy2025/gpttutor-frontend/issues/25). Use Node.js 20.19+ or 22.12+.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the printed loopback URL and upload the verified `Simulation Module Scenario Analysis Model(1).xlsx`. Its SHA-256 is `2998115abd77888ab5fc2d3248d81b60f2ee6c428bfcac29338546ec92f0892b`. The workbook is supplied separately. New, Open and Save are the three icon controls above the workspace. Open restores a versioned local JSON project that embeds the original workbook bytes and restores edited mappings, objectives, decision values and scenarios. Download a new project copy after editing. Source Excel bytes are preserved independently of settings.

## Calculation scope

Only the byte-identical verified Capital planning workbook is accepted. Worksheet variable mappings are B8:B11 and decision slots are C43/D43. Objective and secondary output pickers expose paired numeric rows in columns C and D. The model evaluates these two worksheet-specific decision slots for every scenario. Column D overhead follows C35, as in Excel. A decision value therefore retains the semantics of its chosen column, even when both counts are equal. The economic sheet's 45 formulas are represented by the model-specific evaluator. C48 uses an undefined result when its denominator is zero, equivalent to Excel's division error for that output. Summary sheets, add-ins, arbitrary edited workbook bytes, external links, macros, iterative formulas, and generic Excel formula evaluation are outside scope.

Sensitivity varies one input at a time and reports absolute objective changes over its endpoints. Demand uses the configured sweep, other inputs use the bounds of entered scenarios. Such rankings depend on the ranges and reference scenario. Demand capacity boundaries are the saturation points. Demand equality locations or intervals follow the affine segments between the capacity boundaries. The default profit crossover is 4% demand growth with other assumptions fixed to Likely. Crossovers describe equality in the tested range. Multiple-variable sweeps, probabilities, scenario optimization and tolerances for monetary decisions beyond the calculation comparison tolerance are outside scope.

## Validation

```powershell
$env:SCENARIO_REFERENCE_WORKBOOK = 'C:/path/to/original.xlsx'
npm.cmd test
npm.cmd run build
./excel-reference.ps1 -Workbook $env:SCENARIO_REFERENCE_WORKBOOK -Output excel-reference.json
```

The Excel reference script uses desktop Excel on Windows, opens the workbook read-only, disables macros and link updates, rebuilds formulas after each edit, and closes without saving. The fixture covers stored and edited cases, repeat isolation, decision values, demand endpoints, the 4% equality and both sides of it, and an equal-machine-count division error. Browser acceptance uses `node check-browser.cjs` with Chrome and Playwright installed, `PLAYWRIGHT_MODULE` pointing to the locally installed Playwright package if needed, and `SCENARIO_URL` pointing to the running dev server.

Local acceptance passed 23 automated tests, including 810 formula comparisons across 18 Excel rebuilds and parity at both endpoints of all four sensitivity ranges. The production build passed. Chrome passed at 1440 and 390 pixels, including shared navigation and keyboard account-menu handling, custom edits, discard confirmation, workbook-preserving Save/Open, and unsupported-file rejection.

## Management Actions

The prototype uses a local deterministic mock. `advisor.js` contains the Scenario instruction and bounded context, and [AI-EVALUATION.md](AI-EVALUATION.md) records the evaluation cases and activation gates. Local account display is Session unavailable. Hosted account and Advisor eligibility remain with the platform workstream.
