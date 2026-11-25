# V0.91 Alpha integration checkpoint

The owner-approved Development and Deployment Standard governs this milestone and supersedes earlier conflicting deployment instructions. Scenario owns Alpha delivery and acceptance. Homepage owns Production installation, hosted acceptance, routing, and Explore publication after Alpha acceptance.

## Verified Alpha bindings

- The hosted Forecasting Alpha page and platform session endpoint responded successfully. The Scenario path returned 403 and the Alpha gateway had no Scenario Advisor route.
- The Alpha Navigator runtime already uses an environment-specific model credential, the canonical monthly budget row, and the platform AI master setting. Production bindings must be supplied and verified separately during handoff.
- Deployed Forecasting Alpha uses an expired Forecasting-only pilot ledger and private Forecasting guest proof. Navigator Alpha has its own guest proof and actor, IP, and global admission accounting. A supported shared guest verifier and admission interface for a new Coach still needs confirmation. The monthly budget row alone cannot enforce those admission protections.

## Local candidate and evidence

- The Alpha build uses the Release B account header contract. Local browser fixtures verified signed-in status, logout, and Guest presentation at 1440 and 390 pixels.
- The hosted Advisor handler defines the origin and request checks, trusted actor input, reservation and settlement lifecycle, evidence validation, and handling of ambiguous provider dispatch. The trusted platform adapters and hosted runtime connection are pending.
- All 120 existing and focused tests passed. The nested Alpha bundle built successfully. Hosted authentication, live AI and accounting, and deployed analytical acceptance remain pending.

## Next binding and deployment gate

Confirm the shared Alpha guest verifier and actor/IP/global admission interface for Scenario, or authorize a narrowly scoped shared adapter if one does not exist. Connect the handler and UI, then deploy the environment-specific artifact and validate Guest analytical use, local project Save/Open, bounded fresh AI responses, accounting, and controls. Provide Homepage with the accepted commit, checksums, configuration, focused results, infrastructure delta, and deployment and rollback instructions after Alpha passes.

Observed AWS operations were read-only. No live model call was made. V0.9 and V0.732 remain recoverable.

## Proposed shared binding for platform confirmation

Keep Guest proof issuance and verification, actor/IP/global admission, and atomic reservation and settlement with the platform code that already owns those controls. Expose those operations to Scenario through a private, IAM-authorized, Alpha-only adapter. If the platform already provides an equivalent supported interface, bind to it instead. An existing signed-in principal must come from authoritative platform verification. A Guest must present a platform-issued, short-lived proof that the verifier explicitly accepts for Scenario. An absent or invalid proof must never grant AI access.

- The browser uses only same-origin routes. At the shared edge, derive the viewer IP from the trusted gateway and reject mismatched origins. The Scenario API accepts only the exact POST route and validates the analytical request before reserving usage.
- Scope the adapter caller to the Scenario Alpha Lambda and fix attribution to Scenario on the server. The adapter verifies the actor and viewer IP, applies the existing actor/IP/global checks, checks the master setting, and reserves against the canonical Alpha monthly row in one admission operation. Settlement uses the request identifier and a lease scoped to the original admission. Unknown dispatch stays reserved for reconciliation.
- The Scenario runtime reads the existing Alpha provider credential from Parameter Store under exact resource permissions. It has no access to other Coaches' HMAC keys or admission partitions. Forward no workbook, project file, or user narrative to the admission adapter.
- Before enabling live Alpha, confirm the public Guest proof bootstrap route and cookie scope, private invocation target, authenticated and Guest proof contract, atomic admission and settlement interface, and OFF rollback. Hosted acceptance must verify Guest and signed-in paths, admission denials, the master switch, and charged AI usage attributed to Scenario.

The named owner comments confirm credential and accounting reuse, but do not confirm an interface or authorize Scenario to extend another Coach's runtime directly. The adapter is a proposal for the platform owners in Homepage #11 and Forecasting #16. Deploying a Scenario-only runtime without an approved binding would leave Guest AI unavailable.

## Advisor freeze and remaining acceptance

The owner accepted the single-request Scenario baseline for Alpha. The action-first experiment, runner, and actual paired responses are archived in local commit 6f4dc041e3969e41e18ca59bd4c450eeec458013. They remain outside the release runtime. Keep narrative validation and contradiction checks. No additional optimization is planned before deployment.

Known limitations for acceptance: the baseline can overstate feasibility or recap results. Deterministic checks cover some direction, unit and scope errors but cannot establish that every plausible sentence is grounded. A rejected draft leaves deterministic Insights available. Preserve the distinction between an extrema-only screen and a manually evaluated alternative, and between one-input baseline sensitivity and a scenario outcome. Review paid smoke outputs against those distinctions and the stated economic units.

Once Homepage provides verified hosted evidence for the shared adapter, complete the Scenario release in this order:

1. Record the platform adapter version, allowlisted Alpha origin and path, trusted viewer-IP source, exact private role/route permissions, and hosted proof and master-control checks. Keep the live alias on immutable OFF version 1 while wiring and testing provider-free paths.
2. Verify the Scenario-specific route, Fresh Guest and signed-in browser behavior, tab reload, local Save/Open, and analysis on both reference workbooks. Verify wrong-origin and invalid or absent proof rejection without provider dispatch.
3. With the platform controls verified, publish the Scenario immutable candidate and move the Alpha alias conditionally. Use a bounded live acceptance run for Guest and signed-in requests. Compare the narratives to workbook evidence and confirm Scenario attribution and settlement on the same Alpha monthly row, with no residual unexplained hold. Restore alias version 1 on a material acceptance failure.
4. After acceptance, assemble the exact accepted source commit, SHA-256 manifest of frontend and Lambda artifacts, hosted results and limitations, Production-only credential and ledger references, minimal routing and infrastructure delta, and rollback steps. Homepage owns Production installation and Explore publication. This checklist is preparation, not a Production authorization or an acceptance receipt.

## Hosted Alpha receipt and Production handoff draft

- Source: `45f5403` on `codex/scenario-v091-integration`. The accepted baseline and deterministic validation are unchanged. The experimental prompt is excluded.
- Scenario Alpha UI: https://d6owpirihdsus.cloudfront.net/engent-alpha/scenario/45f5403/index.html . The browser title still identifies the originating V0.9 frontend. This is an Alpha-only pinned path, independent of Explore.
- Lambda: `scenario-alpha-api:live` → immutable version 4, code SHA-256 `7405a757527a96de7abbae2e02c5fc6f398940bab59069417b9ef75b9fc7b470`. Only the exact final Scenario POST route `nfg0olk` goes through integration `96nnep0` to that alias. Administrator master control, guest verification, admission, the one-time dispatch gate, settlement and attribution remain on the shared platform adapter.
- Hosted frontend SHA-256: `index.html` `97a266495664cdd305d40276544ea740694c9af7c7ae8b2a3aefab2016607477`, `index-DFN5qwOl.js` `e52f374f8ad8012c8a6ee5768ed68410172d053bcc922a5cc93dcc1e1220d911`, `index-CtPGU3Dm.css` `896a56dc68888d94ede2335ec0626ba3f85daa74123c430437328e571ab8b4c8`, and `engent-logo-13TNTF-a.png` `4fbccf6dc342440c367c9e4089551bc6ee2ae8e2c18f0844a612951e77d54295`.
- Tests: 122 passed, one skipped, zero failed. Hosted provider-free proof, Origin and IP provenance checks passed. One fresh paid Guest request through the browser UI and exact original workbook returned 200/no-store with 222 words. Scenario journal state was settled with Scenario attribution. Canonical monthly spend rose from 3,204 to 3,411 micro-USD and reserved remained zero. Mobile hosted Guest opened, analyzed, saved, and reopened the original workbook with matching SHA-256.
- Remaining acceptance: real signed-in browser path and hosted flow for the exact owner-approved second workbook. The available `Tempt/Scenarion analysis.xlsx` and retained project both hash to `c47a6d41d0c3c3589880ffbe891ba96b32baeb43d670e20d98054da6750a5176`, rather than the specified `227837ebb1140fddb7e7e0d8308d5e249bb7ba53702f407982ff11f59d84ca37`. The mismatched file is excluded from the acceptance receipt. The dated runbook is a partial handoff pending those gates.
- Alpha rollback: confirm the Scenario live alias still targets candidate 4 and use its current revision as a compare-and-swap guard to retarget immutable OFF version 1. Leave the public API integration on the alias so the route returns no-store 503. Do not revert or reset the budget. If Platform separately needs to roll back Navigator, first restore Scenario OFF in coordination with Homepage.
- Production preparation: use the Production-only Navigator parameter and canonical shared monthly ledger under the existing combined $10 cap. Homepage must supply the Production adapter target, trusted ingress identity, and Production rollout/OFF alias verified under the playbook. The current archive is built with explicit Alpha-only API ID, host, route and SSM path, and cannot be promoted unchanged. No Production resources or Explore links were modified.

## Label-only Alpha frontend release

The hosted Alpha build at source commit 50dcb4d displays **V0.91**. The production build and historical V0.9 checkpoint keep their existing label. The new static version is in its own prefix and only the title changed relative to the accepted V0.91 live smoke build. The JavaScript, CSS, and image SHA-256 checksums are identical. The hosted index returned 200 and contained the corrected title. The runtime source and live version 4 are unchanged, with OFF version 1 retained. See the [Alpha artifact manifest](v091-alpha-manifest.json). For a label-only static rollback, use the prior 45f5403 URL; no API or accounting change is needed.

The original Phase A second workbook and revised V0.33 second workbook remain distinct. The revised workbook's retained Excel parity evidence does not certify the original bytes. Do not substitute it when closing the original-workbook gate.

## Revised second workbook compatibility

Hosted V0.91 Alpha at 390 px opened the retained project containing the validated V0.33 revised second workbook (SHA-256 `c47a6d41d0c3c3589880ffbe891ba96b32baeb43d670e20d98054da6750a5176`), rendered all three Discover Insights questions, saved and reopened the project, and preserved the workbook bytes at the same hash. This was a functional compatibility test without a provider request or fresh desktop Excel parity run.

The exact Phase A second workbook (SHA-256 `227837ebb1140fddb7e7e0d8308d5e249bb7ba53702f407982ff11f59d84ca37`) is unavailable for this release. Its exact-file parity check remains unavailable and is a documented evidence gap for the Production handoff. The owner stopped further searches and is performing real signed-in hosted acceptance. The final handoff awaits their successful result. Alpha still targets version 4, with version 1 retained for OFF rollback.
