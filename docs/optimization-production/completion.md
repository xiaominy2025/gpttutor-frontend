# Optimization Coach V1 — Production completion

Published November 29, 2026 (Central). Operational URL: https://www.engentlabs.com/optimization/ . Explore: https://www.engentlabs.com/explore#optimization . Exact accepted Coach source `de69247b7bd476de261a837be6a12efffff4b8b5`; platform binding/launch source `c24b24d168cfe0d5da7d05a726ab05547305c26b`; draft PR #30. No specialized Coach source or accepted Advisor prompt/guard optimization was introduced.

## Deployed state

- `optimization-prod-api:live` → immutable **3**, alias revision `f62f3e40-3c3f-4955-813d-eb4220a440c7`; runtime ZIP SHA256 `64a580c442985e6150376f6d5e5b5699928eb7e4899f6690dc70c812b3fef77c`. OFF rollback **1** remains verified, mode OFF.
- `optimization-prod-admission:1`; ZIP SHA256 `06c14359b07da9b139c9b2bb6b14235094dd19fdcb1dc07fd60d68e043e3d402`.
- Six independently published static files, including exact hashed worker/WASM. Coach HTML SHA256 `81ff87d72ce699ad1a5425efa7e437e37165d78ea60054fe4f1f2eb023c8493d`, S3 VersionId `Qf4JvkKsBAWwpRpwmMvulJwaFSjQTT7J`. Complete hashes/versions: [production-receipt.json](production-receipt.json).
- Directory HTML SHA256 `ad61b547ec9ccf9c56cc5ceeb98ace002ef89fece4ba4b396f3f709b478c382a`, VersionId `80Tx4oRolpLb_faJ2yMcXBwilWCg1hAH`, ETag `c610a10b6e42ed4db18f3871e2e2fbd2`. Two new immutable directory JS chunks; cosmetic CSS and all existing media unchanged.
- Scoped invalidation `I1S291KH6KMSY80R44QFDTM2CB`: Completed. Only `/optimization`, `/optimization/*`, Homepage/Explore and its HTML alias were invalidated.
- Alpha remains AI ON with exact accepted ZIP digest `eecf3a99783bfe1f41b05489b2769aa18a9f454eb51b26ab0440ac1186f99aaa`. Other protected Coach/BFF aliases and Production master ON revision 1 remain unchanged. Distribution configuration compared exactly identical; ETag advanced from `E1J10Q003SST6Q` to `ENH1HSPANPHIK` without a configuration difference. Viewer code changed only by the two Optimization entry mappings.

## Focused acceptance

Provider-free browser/actual-role checks passed: genuine browser Guest bootstrap and cookie, missing/invalid proof denial, exact Origin, private IAM caller, fresh master, acquire/dispatch/finish replay denial and exact Production SecureString format/access. Local Production-bound fixtures preserved visitor/global concurrency and master-OFF denial without toggling the shared Production control. Quotas remain accepted 2/minute, 5/day, 20/IP/day, one visitor/two global concurrent in Optimization's independent security namespace. No other Coach counters were reset.

One real hosted Guest AI request, **HTTP 200/no-store**, one dispatch, zero retries; request UUID `44109d48-02d9-4f54-8d85-35efdba40e14`. A validated rendered narrative recommended a coordinated pilot, correctly comparing 4.80M modeled gain versus 360K for labor-only at the same 8% relaxation. No further paid tests were run. Bounds retain the accepted input/model/output settings (GPT-6 Luna, at most 2,600 output tokens). Exact provider usage/billing is not returned by this runtime; use native provider monitoring rather than invented application cost figures.

Hosted checks passed for raw XLSX upload, objective/range configuration, HiGHS solve near 59.7M, Optimization Results, Constraint Analysis, Debottlenecking, Discover Insights, real download Save As/Open roundtrip, file-handle adapter Save As/overwrite/Open, Excel download and PDF report rendering. Browser views resized at 1440/1024/768/390 without page overflow. Explore launch/direct/slash redirect/Home links, all six Coach destinations, Optimization podcast navigation and Homepage fit passed. All ten final public static/entry hashes match. Existing analytical/Alpha evidence reused; no unrelated authentication/MFA/analytical campaign.

## Known nonblocking limitations

- Accepted header is Guest-only. Optional authenticated header recognition is not implemented or claimed; it adds no new identity system or authorization bypass. Guest analysis and Advisor are independently operational.
- Native OS dialog automation did not run. Actual browser file-handle adapter workflows and genuine download roundtrip supply alternative evidence; no native-dialog pass claimed.
- Existing CloudFront custom errors can return HTML/200 for backend 403. Direct gateway/private Origin denial remains 403; browser refuses the HTML as an AI result. Shared policy unchanged.

## Resources, costs and rollback

Completed additive stack `engent-optimization-prod`: 15 resources following the existing Simulation pattern (two Lambda functions, roles/log groups/immutable baselines, public alias, exact public/private routes/integrations/invoke grants). Reused existing WWW hosting, API, data table, HMAC, raw Production credential and master; no new DNS/certificate, key, accounts, database, financial service or fixed-monthly service. Incremental charges are normal request/runtime/storage/CDN/log usage plus the one provider request. Provider-native monitoring applies.

Independently executable safe rollback: verify current Optimization alias version/revision matches receipt, then revision-guarded restore to OFF1 using the existing release operator (`runtime.mjs off`); no other alias or master toggle. Restore directory HTML only after current VersionId/ETag/write ID match this release. Prior directory version `s6lAdmfQ1HB35jcJdPjMG9TK8GbbH_Um`, SHA256 `2a76ff623a22db30569cca4a6e995088bcf4dc1215c28fade7e267262c5cd6c6`; downloaded rollback bytes verified. Use conditional If-Match and a fresh scoped invalidation; retain all immutable assets. Viewer rollback requires both current LIVE/DEVELOPMENT code hashes to match this candidate before restoring the captured prior bytes, preserving later owners' changes. No data/counter deletion or financial rollback.

Local guarded journals, ownership/CloudTrail proofs, rollback bytes, screenshots and test scripts remain in `.artifacts/optimization-production-de69247/`. Build receipt notes untracked local AGENTS.md documentation; tracked build source was clean and only explicitly scoped files were committed. PR remains draft; no unrelated branches or application changes were merged.
