# Enhanced Scenario Analysis — Production completion

Published November 29, 2026 (Central), under the owner's explicit publication approval. Live URL: https://www.engentlabs.com/scenario-analysis/ . Existing Explore entry preserved.

Exact accepted source: `475295f9518dbc328a940cfe90623e78f1572742` ([Alpha acceptance](https://github.com/xiaominy2025/gpttutor-frontend/issues/25#issuecomment-7265519807), [Platform handoff](https://github.com/xiaominy2025/gpttutor-frontend/issues/25#issuecomment-7265529979)). Reviewed canonical Playbook v2.7, blob `ac26738ce80cfe804fdcef4cf33c7212186a398a`. The exact Git archive was built with `--mode scenario-production --base ./`; no source edits or Alpha-mode artifact promotion.

## Exact deployed artifact

Production ZIP SHA256 `fb4d856d095631be4fd58feaf537c79e2820ca03c183c6b590ab1c3fde8236fe`.

- `index.html`: `70c41d6e0c034079b895645d7822c1a47051168e3382acb849923abafb79a403`
- `assets/engent-logo-13TNTF-a.png`: `4fbccf6dc342440c367c9e4089551bc6ee2ae8e2c18f0844a612951e77d54295` (reused)
- `assets/index-DdVyTKN6.css`: `1667d06216fb14f5f32fc9ffba07d2160830c2f05f977f6f73d914504556b940`
- `assets/index-uu3N-4az.js`: `fcf2d96c0e03d93dc979a0e0c9dae8a6c16791c22fff26cd163c69444f55d5e1`

Existing bucket `engentlabs-frontend`, prefix `releases/engent-release-a/d6ca341656d1a246ca3c2d7d3ce44ca822876949/scenario-analysis`. Two create-only immutable asset uploads; one reused logo; one conditional HTML promotion. HTML VersionId `mCczvuQev6zoY3Yjt0mJC8qSlPUL7q44`, ETag `dfb9d4423ef633d7f665a3a70c609dfd`, write ID `391f4955-e57c-4372-9d63-905ad2d50fbd`.

Scoped invalidation `I2T83IBNFNJQOZSDB4U8TANBDM` completed on existing distribution `E1V533CXZPR3FL`: `/scenario-analysis`, `/scenario-analysis/*`, `/engent-release-a/scenario-analysis/*`. No directory HTML/Explore, viewer function, response-policy, route, backend, credential, account or infrastructure changes.

## Focused acceptance

Canonical URL, explicit index and all four public assets returned 200 with the exact build hashes. Production mode gives Home `/`, Explore `/explore`, verified Guest header state, shared `/api/platform/navigator/session` bootstrap followed by `/api/platform/scenario/management-perspective`. The hosted bootstrap actually returned 200; the Advisor response was intercepted and synthetic. No paid AI request, runtime dispatch, OTP or Administrator test was run. The Advisor component, request display/serialization and contract files are unchanged from current Production source `4240535`, supporting reuse of existing runtime6 AI acceptance.

Local Production-build and hosted Chrome passed: disjoint mapping, Undo and configuration confirmation; worksheet zoom; keyboard panel resizing and Restore Layout; workbook-linked assumption correction and recalculation with stale-result gating; representative original-workbook analysis and three deterministic insights; Save/overwrite/Save As/Open using genuine browser OPFS file handles with controlled picker responses; preserved source workbook bytes; actual Excel download; PDF print path/report content; and 1440/1280/390 resizing without page overflow. Desktop/mobile hosted screenshots retained. The controlled picker adapter initially returned an unresolved Promise; fixing the harness resolved its Open timeout without any application change.

Reused the accepted 143-test Alpha campaign rather than repeating it. Preserved limitations: native OS picker UI was not separately driven; original second workbook `227837eb` remains unavailable, with prior revised `c47a6d41` compatibility evidence retained; no new desktop Excel parity run.

Final protected-state checks passed: Scenario Production and Alpha live aliases remain **6**; existing Simulation, Optimization, Forecasting, Navigator, Tree, Process and platform aliases/entrypoints preserved; Production/Alpha master state unchanged; existing distribution ETag/configuration unchanged. Only the scoped static writes and invalidation occurred. No new recurring services or provider requests; incremental cost is ordinary static storage/delivery/request use.

## Independent conditional static rollback

Prior HTML VersionId `pli2E3D6DNB.xT536QQbJ4q4o2Uio.Ro`, ETag `0898d44a46d40613d014aa01097ce230`, SHA256 `abd428d40d236b532b0509922ac49d08f85848ad5c8b7542c098cf1f4faf5cb7`. Prior bytes downloaded and verified before writes; all old immutable assets retained.

Use the established release operator `.artifacts/scenario-enhanced-production-475295f/operator.mjs rollback` from the platform checkout. It first checks protected state and current HTML VersionId/ETag/write ID against this release, verifies rollback bytes against the captured checksum, and restores only HTML with conditional If-Match and a new write ID. Stop on later ownership or content drift. Follow with a fresh three-path scoped invalidation and verify the old public HTML hash. Do not use the existing completed invalidation as a new rollback request, delete immutable assets, or roll back runtime6/other Coaches. Rollback is ready; no unnecessary Production flip was performed to test it.

[Sanitized exact versions and acceptance receipt](production-receipt.json). Local build, ZIP, checksums, ownership journal, rollback bytes, screenshots and focused harness remain in `.artifacts/scenario-enhanced-production-475295f/`.
