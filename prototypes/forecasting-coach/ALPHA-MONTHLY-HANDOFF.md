# Forecasting Alpha monthly admission

The current Alpha alias points to Advisor 9 with an admission window ending November 24, 2026 at 00:00 UTC. This candidate retains the Advisor 9 prompt and replaces only admission and accounting. Production runtime 4 and either workspace HTML are independent of this candidate.

The Alpha entry point is `alpha-monthly-lambda.handler`. It binds the existing Alpha API, origin, Forecasting guest cookie and HMAC, shared Alpha provider parameter, and strongly read master switch. Live mode has no date window. Provider-free verification and a limited canary remain separate operator modes. The candidate uses the same $10 monthly CAS as the production adapter and the existing canonical Alpha `NAVIGATOR#BUDGET#YYYY-MM` row. Confirm the cap against the deployed Navigator configuration before installation. The candidate refuses to create an absent shared month, including at rollover. Only the canonical owner initializes that month. No historical pilot rows are read or reset.

Forecasting retains its own guest, IP and global limits. The fixed `FORECASTING#ALPHA / STATE` row tracks quotas, concurrency and Forecasting attribution. Admission and settlement update that row and the canonical budget together. Ambiguous outcomes retain reservations, and settlement always uses the originating UTC month. Use the separate `FORECASTING#ALPHA#VERIFY / STATE` row for provider-free interface checks.

## Proposed role delta

- Keep the exact existing Alpha role, provider and HMAC reads, master reads and log rights.
- Permit `dynamodb:GetItem` on the existing Alpha data table with `ForAllValues:StringLike` on `dynamodb:LeadingKeys` limited to `FORECASTING#ALPHA`, `FORECASTING#ALPHA#VERIFY` and `NAVIGATOR#BUDGET#????-??`. Require `Null: { dynamodb:LeadingKeys: 'false' }`.
- Permit `dynamodb:PutItem` on the two exact Forecasting partitions. Permit it on the Navigator monthly partitions only with `dynamodb:EnclosingOperation = TransactWriteItems`. Evaluate a combined transaction with the actual role. Deny standalone shared-row writes, other Coach partitions, deletion and master writes. Version conditions and update semantics are enforced by the pinned code.
- Seed the two Forecasting rows once with create-only conditions, using the existing production seed schema and the UTC launch date. Do not grant the runtime permission to bootstrap a local row without an existing revision. Retain old pilot rows for historical attribution.

This direct, atomic budget write follows the accepted production architecture. Scenario Alpha currently uses an IAM broker and shared guest controls instead. Review this security boundary explicitly before granting the direct monthly-row permission.

## Verification and rollback

The read-only cutover baseline was Alpha version 9, alias revision `6ef913f6-6485-44c8-9dd7-a846d6c88859`. The expired November pilot reported revision 45, 22 admissions, 2,585 micro-USD spent, zero reserved and zero leases. The canonical November row reported revision 34, 4,402 micro-USD spent, zero reserved and unpaused. These are snapshots. Check the audit trail for any prior transfer before charging. Stop on uncertain attribution, an outstanding pilot hold, or any marker/receipt mismatch.

Use `alphaPilotReconciliation` as an operator-only one-time transaction, outside the Lambda role. It checks the archived pilot revision and the fresh canonical row version and sets a durable import marker in the same write that charges the prior spend. At the captured snapshot the resulting spent balance would be 6,987 micro-USD. Neither row is reset, and the old pilot record stays in place. Verify the marker and accounting from a fresh read before cutover. Never repeat a write with an unresolved outcome.

Confirm source, role permissions, current canonical schema and cap, live API route, cookie and source IP. Verify both controls and the combined transaction with provider transport blocked before enabling live traffic. Publish with handler `alpha-monthly-lambda.handler` and live mode with no `FORECASTING_PILOT_ID`, `FORECASTING_STARTS_AT`, `FORECASTING_ENDS_AT` or verification IP variable. Preserve existing role, resource and concurrency settings. Conditionally move the live alias using its captured or reconciled revision only after the immutable candidate verifies. On rollback, conditionally move just the Forecasting Alpha alias to OFF1 and retain ledger rows, reconciliation receipts and any unresolved holds. Version 9 remains an immutable record with its original expired window. No AWS writes or provider requests were made for this preparation.
