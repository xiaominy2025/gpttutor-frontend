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

In Edge, the machine-options teaching copy opened batch review for B8:B11 using both drag and Shift-click. The reviewed part 6 workbook stores B10 as a number. The original uncertain-variables workbook stores B10 as a Solver formula. To isolate the mapping behavior from Solver compatibility, the browser harness used a copy of the machine-options teaching model with B10 changed to =E10. Simulation rejected B10 as a formula, offered cancellation at the worksheet, and accepted E10 on the same active selection when retried. Both selections cleared after completion or cancellation.

The side-by-side browser run used Scenario V0.93 source at a474965 and the same numerical teaching copy. Both apps completed single-cell mapping, range review, related suggestion confirmation, cancellation, undo and repeated mapping without a reload. The selector and parameter editor activate from plain table cells. Both mixed-distribution teaching runs, seeded replay, and exports passed again.

Reproduction and screenshots are in the local .artifacts/simulation-phase52a evidence folder. Run selection-acceptance.cjs from the Simulation prototype with Node and local Edge. It starts both local previews and uses the extracted Scenario source and B10 fixture in the evidence folder.
