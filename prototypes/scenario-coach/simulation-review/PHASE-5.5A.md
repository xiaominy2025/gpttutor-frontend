# Simulation Coach Phase 5.5A local review

The working baseline is `b6e88b8` on `codex/simulation-coach`, under [Issue #26](https://github.com/xiaominy2025/gpttutor-frontend/issues/26). The current [Engent Labs playbook](https://github.com/xiaominy2025/gpttutor-frontend/blob/main/docs/ENGENTLABS_DEVELOPMENT_DEPLOYMENT_PLAYBOOK.md) is v2.3.

## Project Save and Open

Scenario and Forecasting use a project download, file-input Open and unsaved-change guards. Simulation retains the compatible version 1 project document and file-input Open. First Save or Save As opens the native picker when available. Subsequent Saves write through the same handle while the workspace is open. File names and clean status update after the write closes successfully. Save As is in the menu beside Save. An opened project needs a new picker selection for its first Save because the existing file input supplies a File without a writable handle. A browser without a picker starts a download and reports that it started. It cannot verify that the browser completed the save. Excel and PDF keep their existing commands and purposes.

Verified in desktop Edge with the native Windows picker that first Save commits, a second Save overwrites through the same handle, and cancelling Save As keeps the original file association and unsaved status. Windows Computer Use stopped after cancellation because it could no longer verify the browser URL. The native dialog sequence for writing a separate named copy and reopening it remains for owner review.

Edge browser tests with a controlled picker and real browser filesystem handles passed named Save As, overwrite, cancellation, denied permission, original-file preservation, project round-trip, unsaved-change protections for Open and New, and the before-unload guard. A separate Edge check passed the download fallback. Unit tests cover stream commit failure and abort cleanup.

## Discover Insights

The three existing management questions use the Group 2 simulation summary, the same economic-impact curves that power the tornado chart, and the Group 3 rows for the original and selected decisions. The comparison keeps its wording neutral about the direction of the economic trade-off. The report renders the same findings as the workspace. The Advisor and user-authored Management Actions keep their existing presentation.

- Machine-options model, desktop. At three additional machines, expected profit change was $842K. The chance of reaching a $750K target was 84%. Sales demand growth had a $528K endpoint spread. Moving from three to four machines lowered expected profit change by $100K and widened the central 90% range by $1.03M.
- Uncertain-inputs model, mobile viewport with touch. At four additional machines, expected profit change was $696K. The chance of reaching a $500K target was 69%. Sales demand growth had a $1.54M endpoint spread. Moving from four to five machines lowered expected profit change by $516K and widened the central 90% range by $903K.

The Edge checks verified that both confidence controls update their corresponding findings without dispatching another simulation Worker, the target probability text matches the histogram, and sensitivity remains independent of target and coverage. They checked pending and coincident decisions and compared the exact workspace and PDF print-preview paragraphs. Screenshots and the browser harness are retained in `.artifacts/simulation-phase52a` as `phase55a-insights-0.png`, `phase55a-insights-1.png` and `phase55a-review.cjs`.

## Local reproduction

Run the following from `prototypes/scenario-coach`.

```powershell
npm test
npm run build
npx vite build --config simulation-review/vite.config.js
npx vite --config simulation-review/vite.config.js --port 46378 --strictPort
```

Open `http://127.0.0.1:46378/simulation-review.html` in Edge. Open either project fixture `phase54a2-0.simulation.json` or `phase54a2-1.simulation.json` from the local evidence folder. Save to a disposable folder, edit Management Actions, save again, then use Save As to create a copy and verify that Open restores each version.

The test suite reported 160 passed and one skipped. Both builds passed. No deployment or paid AI calls.
