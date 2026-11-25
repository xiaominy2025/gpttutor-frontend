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
