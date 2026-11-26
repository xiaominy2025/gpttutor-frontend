# Simulation Coach Phase 5.2A acceptance

## Mapping and configuration

Simulation reuses Scenario V0.93’s worksheet grid, selection registry, keyboard and range selection, related-cell suggestions, two-step mapping preview, correction and undo. The Variables and Distributions table has four columns. The floating parameter editor applies the same selection and mapping flow to worksheet sources and offers direct entry for the selected cell. Apply saves the row. The configuration checkmark confirms the full set of assumptions and enables simulation. A subsequent applied change requires confirmation again.

Triangular remains the starting choice. PERT uses the standard beta-PERT shape weight of 4. Triangular and PERT share parameter definitions, so switching between them preserves compatible values and sources. Uniform uses a finite minimum and maximum. The workbook’s numerical format determines how values are displayed and entered.

## Acceptance evidence

- Edge passed the two existing teaching models at desktop and emulated mobile sizes. The browser run exercised variable and parameter mapping previews, direct percentage entry, Apply, Cancel, undo, confirmation, a mixed-distribution run on each workbook, and seeded Save/Open replay. A saved Triangular/Normal project replayed its accepted result.
- Both Excel exports contained the four distribution names and workbook-scale parameters. The first export retained the two batch-mapped worksheet references. The existing PDF print view generated reports for both teaching models with all four assumption types.
- Independent numerical tests used 120,000 seeded samples per tested case. Uniform matched its closed-form mean, variance and support. Beta-PERT matched closed-form moments at two endpoint modes and two interior modes. Tests covered repeatability, matched draws and mapped percentage values.
- The test suite passed 142 tests, with one existing skip. Both the Scenario and Simulation builds completed.
- Browser screenshots, the replay harness and generated review outputs are in the local .artifacts/simulation-phase52a evidence folder.

## Review notes

Mobile coverage used an emulated viewport in Edge. Export checks covered workbook contents and the PDF print view. The browser runs used the established teaching copies. A row still open in the editor is temporary until Apply; the saved project retains applied assumptions and confirmation status. PERT uses a fixed shape weight and the workspace still uses the independent-input assumption.

## Local launch

From prototypes/scenario-coach in the Simulation checkout:

```powershell
npm ci
npx vite --config simulation-review/vite.config.js --port 46259 --strictPort
```

Open http://127.0.0.1:46259/simulation-review.html.

## Owner review follow-up

In Edge, the machine-options teaching copy opened batch review for B8:B11 using both drag and Shift-click. The machine-options teaching copy stores B10 as a number. Both originals store B10 as a Solver formula. The follow-up below records the browser reproduction using the originals. To isolate the mapping behavior from Solver compatibility, the browser harness used a copy of the machine-options teaching model with B10 changed to =E10. Simulation rejected B10 as a formula, offered cancellation at the worksheet, and accepted E10 on the same active selection when retried. Both selections cleared after completion or cancellation.

The side-by-side browser run used Scenario V0.93 source at a474965 and the same numerical teaching copy. Both apps completed single-cell mapping, range review, related suggestion confirmation, cancellation, undo and repeated mapping without a reload. The selector and parameter editor activate from plain table cells. Both mixed-distribution teaching runs, seeded replay, and exports passed again.

Reproduction and screenshots are in the local .artifacts/simulation-phase52a evidence folder. Run selection-acceptance.cjs from the Simulation prototype with Node and local Edge. It starts both local previews and uses the extracted Scenario source and B10 fixture in the evidence folder.

## Configuration reuse review

The accepted Scenario source is a474965ac094d9e58424aec1262879f59bb8c322. Both entry points render the same Configuration, MappedWorkspace, and MappingPreview. The workbook reader, discovery, proposed mapping, selection grid, rectangular matching, related-cell planner, tooltips, worksheet viewer and formula editor are the Scenario implementation. Simulation again uses Scenario's selection initiation, range matching, review and related suggestions, cleanup, cancellation, panel activation and Escape handling. The final control and post-confirmation view follow Scenario. Scenario source and release refs remain untouched.

Simulation replaces the scenario columns with Type and Parameters and uses the same mapping cells and preview for distribution parameters. Monte Carlo confirmation requires editable uncertainty inputs, complete distributions and at most one decision variable. The shared Decision Variables table can hold a larger draft while the user resolves it. Workbook corrections require Simulation to reconfirm assumptions before it will calculate new trials.

The original machine-options part 6 workbook reproduces the owner's result. B8:B11 contains Solver array formulas, including B10 with _xll.PsiTriangular(C10,E10,D10). The evaluator first reports the unsupported array formula at B8, and mapping B10 separately identifies the calculated cell. The preceding report's numeric B10 observation applies to the cleaned teaching copy. The original uncertain-variables workbook also fails evaluation at B8. A supported formula fixture separately shows that a calculated B10 can be rejected and the editable E10 mapped without refreshing. Use the established compatible copies for simulation.

In Edge, the same teaching copy and click sequence passed in Scenario V0.93 and Simulation for single and batch mapping, review, related suggestions, cancellation, undo and repeated selection. Both confirmed via the Scenario configuration control with their respective scenario or distribution prerequisites. The two Simulation teaching runs also passed mixed distributions, saved seed replay and Excel/PDF exports, and an earlier saved project replayed. Local scripts and screenshots are under .artifacts/simulation-phase52a.

## Intelligent mapping follow-up

The part 0 machine-options workbook reproduces the exact previous suggestions B10, E8, E9 and E11. The reader preserves B10 as an empty-text shared-formula follower with a cached 0.02. Scenario discovery's truthiness check treats that follower as a constant, and Scenario Manager membership gives it score 100. E8, E9 and E11 received score 1 from visible formula references. E10 is a constant, but the empty follower text does not expose that dependency to the lexical counter. The evaluator rejects the shared group at B9 before those precedents can serve a usable run. Part 6 is different. Its B8:B11 cells contain _xll.PsiTriangular(Cr,Er,Dr) array formulas for rows r=8..11. Discovery counted their C, D and E parameters as twelve independent candidates, and the evaluator rejects the first array at B8. Remapping those parameters cannot make the original calculate.

Simulation now projects Scenario's ranked suggestions into worksheet-label order and uses the adjacent editable candidate when it was discovered. When the displayed source is a formula or has only a nonadjacent candidate, the row stays unconfirmed for review. The shared mapping review displays every proposed formula input, blocks Apply for the whole batch, and supports Scenario's normal Cancel and retry. A supported formula fixture passed after its editable precedent was selected. The original workbooks were read only. Browser instrumentation reproduced the exact mixed list using the parsed part 0 workbook and pinned discovery, so an asset mismatch is unnecessary to explain the symptom. The owner's historical browser cache was not inspected.

The native-Excel-compatible teaching copies and their independent economic checks are documented in PHASE-2.md and PHASE-5B.md. The verified conversion replaces recognized Solver input wrappers with finite reference values, removes the known output markers and legacy report formulas, and retains ordinary economic formulas. Use those existing copies for Simulation. The worker, distributions, replay and exports retain the accepted paths. Browser evidence is in .artifacts/simulation-phase52a, including intelligent-mapping-check.cjs and the discovery JSON for both original variants.

## Configuration presentation refinement

The Distribution Type cell opens a compact selector in the accepted family order. The nonmodal parameter editor anchors to its Parameters cell and repositions within the viewport. Scenario icon controls expose Edit selected value, Undo parameter edit, Apply parameters and Cancel. Valid unapplied changes highlight Apply. The same peak-scaled theoretical density chart powers editor and mouse hover. Its horizontal positions preserve the actual parameters and units. Normal uses a one-standard-deviation distance from its mean; Uniform shows its two bounds. The preview consumes no draws. Invalid parameters suppress the curve and disable Apply.

Guidance attaches to the existing mapping selection and counts the expected worksheet cells. It disappears on worksheet selection, review or cancellation and does not add a confirmation. Valid staged worksheet corrections highlight the existing checkmark. The discard icon and its tooltip use the existing discard action.

Local Edge evidence includes the desktop and emulated mobile editor, dropdown, four curves, hover, two guidance states, active correction controls, and confirmed configuration. The focused browser harness checks theoretical curve shape, equal Uniform bounds, parameter mapping and editing, staged correction discard and confirmation, and reconfirmation when a parameter source changes. The four-row Scenario comparison verifies both mapping review stages and selection cleanup. Reproduction scripts and screenshots are in .artifacts/simulation-phase52a.
