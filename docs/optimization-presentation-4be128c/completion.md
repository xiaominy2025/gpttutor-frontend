# Optimization presentation release — 4be128c

Source: `4be128cc2292eb95f80327327314fa6e178ae9af`. Canonical Playbook v2.7 default-branch blob `77f48f3e7db07f386ac00e58e5b117015d656ab3` reviewed. Owner approval and accepted 41-test evidence: Issue #28 comments 7297129626 and 7296978205.

Exact Git archive rebuilt with the existing Production binding recipe: relative same-origin Navigator bootstrap and Optimization Advisor, existing WWW Home/Explore, scoped unchanged CSP and HiGHS worker/WASM. Only AnalysisPanels.jsx, exports.jsx, style.css and presentation.test.js differ from accepted V1.1; no solver, prompt or runtime edits.

See production-receipt.json for all immutable artifact hashes, S3 versions, promoted HTML ownership, invalidation, hosted acceptance and rollback reference. Local operator, full journals, captured previous bytes and screenshots remain in .artifacts/optimization-production-4be128c/.

Rollback independently: verify the current HTML VersionId, ETag and release write ID still match the receipt. Fetch retained V1.1 HTML version 7VQc8ix4SEPnqNOEp39Ql727VsWgm38K; require SHA-256 45f39c2083f52d9f98940eea1c5f22033b03cdaf781965aae515226906ca6634. Restore those bytes with If-Match against the current owned ETag, preserving HTML content/cache settings and recording a new rollback write ID. Invalidate only /optimization, /optimization/* and /engent-release-a/optimization/*. Stop on drift; keep all immutable old/new assets. Runtime5 is unchanged and requires no rollback.

Limitations retained: header is Guest-only rather than optional shared signed-in recognition. Native OS file dialogs, broad analytical tests and paid Advisor tests are not repeated for this presentation-only release; accepted evidence is reused. Provider-free short/long Advisor fixtures verify layout, not model quality. The Aggregate Planning acceptance fixture preserves original model formulas and adds only explicit zero-bound/label helper cells outside its analytical area.

Preflight metadata compatibility: prior V1.1 stored its SHA-256 as the S3 checksum rather than custom metadata. Both stored checksum and downloaded-byte SHA-256 were verified against the accepted receipt, retaining integrity, VersionId and ETag protections. No security safeguard was removed.
