# Scenario Analysis Coach V0.93 Alpha

The [release manifest](v093-alpha-manifest.json) pins source and frontend checksums. This is a static frontend release. Alpha keeps the accepted Advisor on Lambda version 4 and retains OFF version 1.

## Export

Export Excel appends numeric Scenario Results, Sensitivity Analysis, and, when valid, De-risking Analysis to the original economic model. The report data are point-in-time values, formatted with the source workbook's number formats. The workbook retains original worksheets, formulas and confirmed corrections. Trial assumptions and proposed alternatives appear only in the appended data. The exporter adds no charts, images, formulas or AI calls. For imported models with existing report names, it appends a numeric suffix.

Sensitivity sheets include the baseline tornado ranking and ranges, the selected trial curve and the inputs held constant. The de-risking result contains all configured measures per scenario and the primary-output curves at confirmed baseline assumptions. Unsupported or invalid calculations are omitted. Excel may round the display according to the source format and has its own numerical precision limits; the export does not apply UI abbreviation or rounding to cell values.

## Evidence and rollback

- Node regressions: 124 passed, one skipped, zero failed.
- Chromium verified the original Capital Planning workbook at 1440 px and revised second workbook at 390 px. Both downloaded baseline and distinct-alternative Excel exports. The Export Excel tooltip, PDF control and local project save were checked.
- Model XML was identical in exports without corrections, preserving 47 and 45 original formulas respectively. Appended sheets contained numeric cells with originating format styles and no added charts or formulas. A separate confirmed B8 correction persisted, with original formula nodes and styles intact. An export with two colliding sheet names preserved the existing sheets and appended suffixed names.
- Desktop Excel opened both alternate exports read-only and independently recalculated 23 values in each: nine complete scenario outcomes, nine alternative scenario outcomes, three What-If outputs and two current sensitivity samples. No changes were saved from the Excel verification.
- The Phase A second workbook hash `227837eb…` is unavailable. The tested revised reference is `c47a6d41…`. No new AI calls or backend changes were made.
- Presentation rollback is the preserved [V0.92 Alpha URL](https://d6owpirihdsus.cloudfront.net/engent-alpha/scenario/bb87cbc/index.html). Use the existing guarded Scenario alias rollback to OFF1 only for an Advisor incident. No Production changes were made.
