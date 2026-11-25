# Scenario Analysis Coach V0.92 Alpha release

Source pin: `bb87cbc2096dca6c6f6d5e5a2b3ffa37c59a63c5`. The build uses `vite build --mode scenario-alpha-live --base=./`. See [artifact manifest](v092-alpha-manifest.json) and the [V0.91 platform and runtime receipts](v091-alpha.md).

## Changes and acceptance

- Discover Insights retains teal question headings, with normal-weight answers and currency zero rendered without decimals. The Advisor formats explicit money and percentages after validated generation. Its original response remains the basis for factual checks. Compact rounding leaves distinct amounts exact if their formatted values would collide.
- The five-control file toolbar keeps New, Open, Save, and Economic Model Excel export. The new Decision Report opens the browser print dialog. Save as PDF creates the local file with selectable text and vector SVG charts. Export makes zero AI calls. It uses the current live trial and confirmed analysis, renders only the current valid alternative, and omits unavailable or stale Advisor text. Raw advice and report data remain in memory.
- 124 Node tests passed with one skipped and zero failed. Focused Chrome checks at 1440 and 390 px used the verified original Capital Planning model `2998115a…` and revised second model `c47a6d41…`. Checked keyboard tooltip and native duplicate removal, Save/Open, Economic Model Excel, valid alternative inclusion and omission, management actions, saved current advice and stale-advice omission. Advisor generation used a stub for presence, formatting and freshness checks. The export requests made no AI calls. Both Chromium-rendered sample PDFs were four pages and reviewed visually with selectable data tables, chart geometry and page footers. The narrow test is a Chrome viewport emulation, not a physical mobile print dialog.
- Original Phase A second workbook `227837eb…` remains unavailable for exact-file parity. Revised workbook evidence stays separate. The owner retained the real signed-in hosted acceptance check; there is no reported acceptance result yet. Native Save as PDF and margin-box footer support vary by browser and device. The known baseline semantic-validation limitations are documented in the V0.91 receipts.

## Deployment and rollback

The V0.92 frontend uses the existing versioned Alpha static mapping and exact Advisor route. The live AI alias remains Scenario Lambda version 4; rollback version 1 is retained. There are no new credentials, backend code changes, shared routing changes, or paid requests in this release. V0.91 remains online at https://d6owpirihdsus.cloudfront.net/engent-alpha/scenario/50dcb4d/index.html. To roll back the presentation, use that pinned URL. For an Advisor incident, follow the existing revision-guarded alias rollback to OFF1 in the V0.91 receipt. Leave accounting intact.

## Homepage handoff

V0.92 is an Alpha-verified frontend package. Production installation and Explore remain with Homepage under the Deployment Standards Playbook. Before proceeding, record the owner's signed-in acceptance result, carry forward the exact-file parity evidence gap, and pin the Production-specific runtime and public route with the existing shared credential, proof and ledger. The Alpha frontend and backend have explicit Alpha integrations; a Production build must bind the Production endpoints and pass hosted checks. No Production rollout is implied by this Alpha release.
