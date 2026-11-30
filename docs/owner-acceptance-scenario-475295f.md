# Scenario reference — owner acceptance and freeze

The latest owner-accepted Scenario Analysis reference is frozen at exact source [`475295f9518dbc328a940cfe90623e78f1572742`](https://github.com/xiaominy2025/gpttutor-frontend/commit/475295f9518dbc328a940cfe90623e78f1572742).

[Owner acceptance and read-only verification](https://github.com/xiaominy2025/gpttutor-frontend/issues/25#issuecomment-7265851879). Live: https://www.engentlabs.com/scenario-analysis/ . Production uses the accepted source built with `--mode scenario-production --base ./`; no Alpha-mode artifact was promoted.

Read-only acceptance confirmation found the public route and all four artifact hashes identical to the [immutable Production receipt](https://github.com/xiaominy2025/gpttutor-frontend/blob/7ebc7743b017db9206b3d4d39b9dc30103e7fec0/docs/scenario-enhanced-production/production-receipt.json). ZIP SHA256: `fb4d856d095631be4fd58feaf537c79e2820ca03c183c6b590ab1c3fde8236fe`. HTML SHA256: `70c41d6e0c034079b895645d7822c1a47051168e3382acb849923abafb79a403`; S3 VersionId `mCczvuQev6zoY3Yjt0mJC8qSlPUL7q44`, ETag `dfb9d4423ef633d7f665a3a70c609dfd`. Alpha and Production runtime aliases remain version **6**.

No redeployment, AWS writes, paid AI testing or redundant regression tests were required for this acceptance confirmation. Backend, authentication, security, credentials, quotas and other Coaches were not changed.

Future Coach development should inspect this exact source and reuse applicable mapping, worksheet interaction, linked recalculation, temporary resizing/restoration, local project and export practices. Preserve Coach-specific analytical effectiveness; do not impose identical layouts or treat the reference as authority to change shared security contracts. Preserve the immutable baseline and make future enhancements as separate releases with their own acceptance records.

The existing [conditional static rollback](https://github.com/xiaominy2025/gpttutor-frontend/blob/7ebc7743b017db9206b3d4d39b9dc30103e7fec0/docs/scenario-enhanced-production/completion.md) remains available. Prior HTML VersionId `pli2E3D6DNB.xT536QQbJ4q4o2Uio.Ro`, ETag `0898d44a46d40613d014aa01097ce230`, SHA256 `abd428d40d236b532b0509922ac49d08f85848ad5c8b7542c098cf1f4faf5cb7`; prior bytes and immutable assets retained. Restore only after matching current release ownership/VersionId/ETag/write ID, with conditional If-Match and a fresh Scenario-only invalidation. No runtime rollback is needed for this frontend reference.

Accepted limitations remain: native OS picker UI was not separately driven (genuine browser OPFS handles with controlled pickers and file roundtrips passed); original second workbook `227837eb` remains unavailable with prior revised `c47a6d41` evidence retained; no new desktop Excel parity run. The accepted 143-test and hosted Alpha evidence is reused.
