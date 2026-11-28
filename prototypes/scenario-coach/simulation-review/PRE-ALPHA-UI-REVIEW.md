# Simulation Coach final UI review before Alpha

Local UI milestone from `95598d2` under Issue #26 and the Engent Labs Development and Deployment Playbook v2.5. No deployment.

## Desktop layout

The default desktop split is **45:55**. Edge at normal zoom compared 50:50, 45:55 and 40:60 at 1,440 px and 1,280 px. Moving to 45:55 increased the visible worksheet from 633 to 701 px at 1,440 px and from 553 to 613 px at 1,280 px. It also provided more room for the results, sensitivity chart, De-risking and Advisor. At 1,280 px, 40:60 made variable labels wrap more and moved the configuration reset control to a separate line. At 390 px, panels retained their natural stacked heights and had no page-level horizontal overflow. The desktop Advisor and Insights panels keep their natural heights because the amount of Advisor content changes after generation. The existing workspace separator was retained. No new resize UI was introduced.

The Advisor generation icon now centers on the textarea. The field label remains bold and typed text uses normal weight. The Advisor prompt received one isolated wording correction about lower positive profit. The analytical and AI workflows otherwise remain as reviewed. These UI checks made no provider calls.

## Direct worksheet editing

Simulation supports double-clicking a single worksheet cell to edit it in place. It uses the same draft, formula handling, workbook validator, pending corrections and final confirmation as the formula bar. Enter applies a validated draft to pending corrections. Escape cancels the current draft. Confirm Model Corrections commits the pending correction and invalidates the prior simulation. The formula bar remains available. Single click and range selection keep their mapping behavior. A selection made during mapping cannot start a correction on the second click.

The formula bar uses the worksheet selection blue for the selected cell, an inset accent for an active draft, a dashed green border for a pending applied correction, and a solid green border when reselecting a confirmed correction. The pending and confirmed appearances also have state tooltips.

## Acceptance

Edge verified viewports at 1,440, 1,280 and 390 px, text and icon alignment, results and sensitivity rendering, and mobile stacking. Worksheet checks covered selection, double-click, Escape, invalid circular formula rejection, valid formula Apply, Undo, Shift range, formula-bar Apply, final confirmation, stale results and corrected-project save/reopen. Opening a single mapping with a double-click and reviewing a batch did not open the in-cell editor. Both builds and the full test suite passed (165 passed, one skipped).

Screenshots and repeatable Edge harnesses are under `.artifacts/simulation-phase52a`. The primary screenshots are `final-ui-model-1440-45.png`, `final-ui-model-390-45.png`, `final-ui-advisor-1440.png`, `final-ui-advisor-390.png`, `final-ui-results-1440.png`, `final-ui-results-390.png`, and `final-ui-edit-draft.png`.

## Configuration table and worksheet zoom follow-up

The uncertainty table uses 32% Label, 12% Input, 19% Type and 37% Parameters. All three configuration tables use normal-weight data labels with smaller source references and bold headers. The desktop 45:55 split remains. Mobile verification exposed and corrected overlap between the Simulate control and removal icon.

Simulation-only worksheet zoom defaults to 100% and scales the grid from 60% to 150% in 10-point steps. The Data & Model header shows zoom out, a percentage readout, zoom in and a separate reset button. Zoom is a view setting for the current workspace and is independent of saved project contents. The formula bar and configuration tables stay at their normal size.

Edge verified the proportions, typography, worksheet scaling and page width at 1,440, 1,280 and 390 px. At laptop width, checks passed for zoomed selection and range selection, double-click editing and Escape, zoom reset, parameter Apply, variable removal and Undo. Screenshots are `final-configuration-{1440,1280,390}.png` and `final-worksheet-zoom-{1440,1280,390}.png`. Both builds passed and the test suite reported 165 passed and one skipped. No provider calls or deployment.

The header follow-up verified zoom limits, reset, both scroll axes, selection, formula-bar editing, inline draft continuity and correction Undo in Edge at 1,440, 1,280 and 390 px. Zoom preserved the open project status and displayed results. Mapping checks changed zoom mid-selection. Header screenshots are `worksheet-zoom-header-{1440,1280,390}.png`.

## Workspace-wide typography follow-up

This pass keeps the configuration ratios, the 45:55 workspace split, worksheet zoom, and existing mobile stacking. Simulation now uses the accepted system typeface, dark text, muted secondary text, and teal emphasis consistently across panel headings, tables, inputs, plots and narrative sections. Ordinary text and control labels use normal weight. Checked modes and key chart values remain emphasized. The two narrative panels share 15 px text and 22.5 px line height. Confidence buttons and their numerical fields have the same 38 px height in both analyses.

Analysis panels share compact padding, chart frames and secondary note typography. Histogram subtitle spacing is tighter. The histogram, tornado and De-risking geometry and tooltip content are unchanged. The workbook selection and correction styling remains distinct. The accepted distribution and output table controls continue to use their existing interaction logic.

Full-workspace screenshots are `workspace-typography-before-{1440,1280,390}.png` and `workspace-typography-after-{1440,1280,390}.png` in the local evidence directory. The same teaching project, expanded panels, and provider-free Advisor preview were used for both sets at normal browser zoom. Edge verified uniform confidence controls, narrative typography, likelihood and confidence changes, De-risking confidence, workspace width, input editing, configuration proportions and zoom. Both builds and the full suite passed. No model, AI, project-format or deployment changes.

## Configuration height follow-up

The configuration table now identifies Uncertain Variables in its group heading and exposes the independence assumption through the adjacent focusable information tooltip. The standalone note and Simulation Settings heading were removed. The runs label and compact input share a line, followed closely by Confirm & run simulation. The Data & Model header keeps plain minus and plus buttons with the read-only percentage. The desktop sheet scroller can shrink with the configuration panel. Mobile height follows the existing stacked layout.

Edge measurements on the same teaching project at normal zoom showed:
- 1,440 px: both panels from 1,028 to 932 px.
- 1,280 px: both panels from 1,088 to 992 px.
- 390 px: configuration from 1,164 to 1,088 px, Data & Model at 817 px.

Edge verified the keyboard tooltip, aligned input, zoom controls, internal worksheet scrolling, and desktop panel alignment. Full before/after screenshots are `configuration-height-{before,after}-{1440,1280,390}.png`. The 45:55 layout and table proportions remain. No analytical, AI or deployment changes.
