# Forecasting quota-only cutover

Scope is Alpha first, with a separate Production package for review. Reuse the existing Forecasting Lambda, data table, one-way guest proof, shared provider parameter, master switch and two public POST routes. No routing, UI, model, prompt, provider-account, shared money row or other Coach changes are part of this work.

## Candidate

Handler `forecasting-quota-lambda.handler`. Set `FORECASTING_ENVIRONMENT=alpha` or `production` explicitly. Live mode also requires `FORECASTING_MODE=live`. No pilot ID, cap, financial fields, window or IP override is configured in live mode. The stage fixes Origin, API, table, cookie, signing parameter and provider parameter; a wrong API or Origin is rejected. Verification is a separate immutable, restricted, provider-blocked version with its own fixture quota row and maximum five-minute operator window.

The runtime ZIP is the transitive import closure of its entry point plus the package metadata. It contains the shared request validation and provider transport, and a quota-only CAS store. The legacy financial runtime, pricing wrapper, monthly ledger and shared-budget adapter are outside that closure and outside the ZIP. The deployable entry imports only DynamoDB GetItem and PutItem and SSM GetParameter. The migration helper is operator-only and is excluded.

The runtime preserves two requests per guest per minute, five per guest per UTC day, twenty per IP per day, a hundred overall per day, one live lease per guest and two globally. It uses a strong read and revision CAS on one Forecasting partition. Expiry is 35 seconds, exceeding the existing 25-second Lambda timeout. A confirmed completion releases only its own opaque lease. Ambiguous transport failure leaves the lease to expire and the request stays counted. No provider retries, monetary reservation, pricing, settlement, attribution or financial cutoff apply on this path. The bounded input/output policy and a fresh master check before dispatch remain active. Billing measurements belong to the provider; the runtime does not log prompts, credentials, or raw viewer identifiers.

## Exact IAM data scope

| Stage | Master read | Runtime quota reads and conditional writes |
| --- | --- | --- |
| Alpha | `AI#CONFIG / STATE` in the existing Alpha table | `FORECASTING#ALPHA#QUOTA / STATE`, `FORECASTING#ALPHA#QUOTA#VERIFY / STATE` |
| Production | `AI#CONFIG / STATE` in the existing Production table | `FORECASTING#PROD#QUOTA / STATE`, `FORECASTING#PROD#QUOTA#VERIFY / STATE` |

Use `dynamodb:GetItem` and `dynamodb:PutItem` for the two stage-specific keys with `ForAllValues:StringEquals` on `dynamodb:LeadingKeys` and a `Null:false` guard. Retain the existing master projection, exact server-side SSM reads and log scope. Do not grant `Scan`, `Query`, `UpdateItem`, `DeleteItem` or access to another Coach's data. Alias OFF1 remains permission-independent. Add own quota access only for staging, then remove Forecasting's old financial-row and canonical monthly grants after the quota-only compatibility floor is established. No Navigator role or ledger writes are needed.

## Counter carry and rollback

1. Capture the exact Alpha11/Production4 aliases, role policy and immutable OFF1 before writes. Confirm no overlapping platform changes. Stage the quota-only role permissions and private immutable verification version.
2. For Alpha, use a conditional alias move to OFF1, then wait past old Lambda's full execution window and confirm the active execution drain. This gate concerns execution only. Leave historical cost rows, uncertainty holds and prior spend intact. No financial reconciliation is needed.
3. Strongly read the stage's old own-state row after drain. Use `forecasting-quota-migration.mjs` to conditionally check that revision and create the two new quota rows once, using current UTC day. Carry exact current-day guest/minute/IP/global counters verbatim. A normal UTC day transition expires only prior-day counts. Seed empty concurrency only after the runtime drain. Verify output counts against the snapshot without emitting actor/IP keys. A retry or mismatched revision stops the migration. Neither the source row nor the shared financial row is written.
4. Privately invoke the provider-blocked verification version against the seeded verification row. Check exact role scope, bad Origin/proof, trusted IP, master denial, bounds, rate limits, concurrency expiry and no provider dispatch. Verify the live immutable version uses the exact stage and handler. Shift OFF1 to quota-only via CAS and run non-billable public guest readiness checks. Keep Production at package-only review until independently authorized.
5. Routine rollback is a conditional move to Coach OFF1 or the last verified quota-only version using the same quota state. Do not restore a financial paid version as ordinary rollback. Freeze the historical spending and archived leases.

Provider project budgets and alerts remain an external dependency. A project owner must verify the intended notification thresholds and recipients for the existing Alpha and Production projects. The implementation does not inspect or change provider console settings.
