# V0.9 release preparation and eventual deployment

## Reproduce and verify the local artifact

From the Scenario Coach directory at the manifest source commit, use Node 22.17.1 or a supported Node 22 release, npm with the committed lockfile, and run `npm ci`, `npm audit --omit=dev`, `npm audit`, `npm test`, then `node release/package.mjs <new-output-directory>`. The packager builds with `--base=./`, writes the manifest with exact commit, dependency files and per-file SHA-256, and produces a ZIP plus SHA256SUMS. Verify every hash after copying. The archive contains the static frontend, lockfile, gating documents and proposed backend contract. It omits workbooks, project files, source maps, secrets, eval fixtures, hosted credentials and deployable local Advisor middleware. Deploy only the frontend subtree after approval. The production build deliberately disables AI independent of server configuration.

## Approval gates and sequencing

1. Freeze the manifest hash and recorded source commit. Verify the archived frontend on a clean browser, both verified workbooks, a round-tripped project and both desktop Excel exports.
2. Obtain explicit approval of the static-only scope or a future Advisor pilot, URL and routing, existing resource reuse, guest access or shared session design, and any IAM or platform changes. Confirm identity and resource owners. No approval is implied by this runbook.
3. In approved staging, record previous prefix/HTML versions, assets, cache behavior, route target and Explorer link state. Keep a known absent-route or prior-version rollback. Review response headers and auth redirects on the proposed hostname. Verify expiry, logout and wrong-user entitlement before using hosted authentication.
4. After separate deployment approval, upload content-hashed assets under the isolated versioned prefix, then publish its HTML. Route the approved prefix via HTTPS and revalidate its HTML. Scope cache invalidation only to Scenario HTML or the approved prefix. Keep earlier assets available.
5. For the static release, keep the Advisor route unmapped and verify no POST from the build. For a separately approved future Advisor, stage a Scenario-only route and an OFF version, then validate exact Origin, authenticated entitlement, shared admission, fresh generation, blocked unauthorized/over-limit requests, and redacted monitoring. Never bind the localhost middleware publicly.
6. Direct URL smoke checks precede any approved Homepage/Explore publication. Test keyboard and mobile, sign-in return/logout if approved, workbook/analysis/exports, Notes, and network/Advisor failure. Publish the Explore link only through its separately authorized workflow. Monitor static availability, authentication failures and redacted aggregate errors. With hosted AI, also monitor latency, admission, confirmed usage and audit reconciliation.
7. Record versions, manifest, runtime, rollback targets and observed results in Issue #25.

## Rollback

1. For a hosted Advisor incident, disable only Scenario dispatch at its independent OFF route/alias and verify denied requests reach no provider. Resolve outstanding holds via platform procedures. Leave shared secret and master budget unchanged.
2. Revert the separate Explore link if published. Restore prior Scenario HTML/versioned prefix or disable the new path if there was no Scenario release. Restore the prior Scenario-specific API and routing only, and revalidate the affected HTML. Leave other Coach routes, CDN behaviors, certificates and auth untouched.
3. Verify absence or prior Scenario version, no chargeable Scenario request, shared account login/logout, existing Coach URLs and local project portability. Stop if rollback would require a shared change outside approval. Record the rollback versions and timestamp.
