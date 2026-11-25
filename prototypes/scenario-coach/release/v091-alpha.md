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
