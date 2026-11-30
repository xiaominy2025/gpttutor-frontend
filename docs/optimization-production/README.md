# Optimization Coach V1 Production publication

Accepted Coach source: `de69247b7bd476de261a837be6a12efffff4b8b5`; Alpha handoff: https://github.com/xiaominy2025/gpttutor-frontend/issues/28#issuecomment-7262841629 . Follow the current canonical Playbook (v2.7 reviewed). Do not restore the earlier missing-economic-anchor rejection behavior.

## Integration

Public workspace: https://www.engentlabs.com/optimization/ . Existing WWW CloudFront/S3, existing HTTP API `eoszayfkqd`, independent stack `engent-optimization-prod`. Existing Optimization Explore section receives the established 26px/44px accessible launch icon; no section redesign or media changes.

The binding-only build script reads an immutable archive of the exact accepted commit under `.artifacts/optimization-production-de69247/source`. Provide its locked browser dependencies without changing the accepted package lock. It preserves the accepted analytical, workbook, local-project, Advisor prompt/model and corrected validation source. Compile the existing hosted API selector, use relative `/api/platform/navigator/session` bootstrap and `/api/platform/optimization/management-perspective`, preserve WWW Home/Explore links, and add an Optimization-HTML-only CSP. No global response-header policy change. HiGHS worker/WASM assets are content-hashed, served as JavaScript/application-wasm with immutable cache headers. The HTML entry has revalidation cache headers and retained S3 versions.

Advisor binds Production origin/API, environment `prod`, existing raw-key `/decisionnavigator-prod/openai-api-key`, and exact private SigV4 POST `/internal/coaches/optimization/ai`. Admission uses only existing Production HMAC and strong master-state reads plus `NAVIGATOR#OPTIMIZATION#*` security records. The shared key is neither copied nor printed. No financial ledger, reservation, settlement, cost attribution, new provider key or account system.

Accepted Guest controls remain 2 requests/minute, 5/day, 20/IP/day, one per visitor and two globally concurrent, one-shot dispatch and replay denial, 16,000-byte public body, 8,192 conservative input bound, 24,576-byte provider envelope, and accepted 2,600 output-token maximum. Existing other-Coach counters are untouched. Master ON is necessary; OFF/unavailable denies new dispatch. Tests use mocks for OFF rather than toggling the shared Production switch.

## Resources and release

Fifteen additive CloudFormation resources reuse the Simulation pattern: two isolated Lambda functions, roles, 14-day log groups and immutable baseline versions; public live alias initially OFF1; two exact API integrations/routes and scoped invocation grants. Runtime credentials/master/admission permissions are exact; no changes to existing Coach roles. No DNS, Cognito, accounts or project-data resources. No new fixed-monthly service; incremental Lambda/API/log/S3/CDN usage is proportional to traffic, with provider-native usage notifications rather than an application hard dollar cap.

Guarded sequence: capture protected versions and rollback bytes; inspect Add-only change set; install OFF1; provider-free immutable probe with actual runtime-role/Guest/Origin/replay/master/credential evidence; publish static dependencies and narrow viewer mapping; verify real Chrome wasm solve and exports; publish verified live Advisor version and conditionally promote alias; one no-retry hosted Guest canary; only after success conditionally promote directory HTML and invalidate scoped website paths. Lambda revision/ownership checks reuse the established completed-revision and CloudTrail helpers.

## Acceptance limitations and decisions

Optional shared sign-in is not implemented by this accepted workspace: its header is Guest-only and makes no account or entitlement claim. Guest analysis/Advisor access is independent and verified. This is the explicitly permitted nonblocking optional integration gap, not a new identity system or authorization bypass. Users may use existing central sign-in through Explore, but this release does not claim a returning authenticated header.

Native OS Save/Open dialog automation is not claimed. Focused browser file-handle adapter Save As/overwrite/Open, real download roundtrip, Excel download and PDF DOM rendering provide alternative acceptance. Preserve Alpha and accepted mathematical evidence; do not repeat the full analytical campaign.

Existing CloudFront custom-error handling can turn backend 403 into website HTML/200. Wrong-Origin denial is verified against the gateway and private adapter; the browser rejects HTML as an AI response. No shared error-policy change is bundled here.

## Independent rollback

Primary safe rollback: conditionally restore only `optimization-prod-api:live` to immutable OFF1 after checking the current alias revision/version and release ownership. Keep immutable frontend dependencies and all other aliases/Alpha/master state unchanged. Normal releases must not blindly redeploy the stack template over independently promoted versions.

Explore rollback restores the captured prior directory HTML bytes only if the current S3 VersionId, ETag and write ID belong to this release; follow with a fresh scoped invalidation. Viewer rollback restores its captured prior code only if both current LIVE and DEVELOPMENT hashes still equal this release's candidate; otherwise retain later additions and coordinate. No data/counter cleanup, blanket S3 sync/delete or unrelated Coach rollback.

Exact hashes, versions, hosted results and previous HTML/viewer references are retained in the release journal and final completion receipt under `.artifacts/optimization-production-de69247/` and recorded in Issues #11/#28.
