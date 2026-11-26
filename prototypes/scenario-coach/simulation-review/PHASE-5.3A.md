# Simulation Coach Phase 5.3A local acceptance

## Execution and results

Analysis Configuration now discloses independent inputs and offers one run setting, defaulting to 1,000. Its Scenario checkmark validates the mappings, parameters, count and existing work budget. Confirming starts the Worker and opens Simulation Results. The initial run evaluates the model's current decision. A later Compare alternatives action uses the same seed so matching decisions receive identical uncertainty draws. Seed and replay mode are saved. Existing comparison projects reopen in their original mode.

Explore Simulation Results provides central coverage (80% by default), optional target and inclusive At least and At most directions. Those controls use existing outcomes. Cancellation stops the active Worker. Failed or incomplete runs withhold their statistics. The sampling implementation and worker protocol are unchanged.

## Previous failure

The Phase 5.2A browser reproduction reached the generic number error with a blank Random seed, a valid count, accepted independence and entered alternatives. A second try with a seed and blank alternatives reached the separate two-value requirement. Neither started the Worker. The previous independence checkbox also gated the Run button. Configuration now discloses that assumption directly and runs without an alternatives list or target.

## Evidence and reproduction

The Edge harness in .artifacts/simulation-phase52a/phase53a-browser-check.cjs tests the two compatible teaching workbooks at desktop and a 390 px emulated viewport. It checks highlighted confirmation, automatic seed, no-target completion, percentile and direction changes without another Worker request, exact baseline replay, identical outcomes for the same decision in a later comparison, Excel and PDF, and legacy replay. It holds a Worker request to exercise cancellation and injects a Worker error to exercise the failure display. A real worksheet formula with a zero denominator on one seeded draw checks that invalid trials suppress results exploration and export. Settings, results, progress and failure screenshots live beside the harness.

Run from prototypes/scenario-coach with npm dependencies installed.

```powershell
npx vite --config simulation-review/vite.config.js --port 46348 --strictPort
```

Open http://127.0.0.1:46348/simulation-review.html.
