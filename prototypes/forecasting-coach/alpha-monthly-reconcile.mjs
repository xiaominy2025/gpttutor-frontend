import { monthlyBudgetMicros } from "./production/monthly-ledger.mjs";
import { alphaMonthlyBindings } from "./alpha-monthly-runtime.mjs";

const month = "2026-11";
const pilot = "FORECASTING#PILOT#alpha-20261122";
const marker = "forecastingPilot20261122";
const number = value => ({ N: String(value) });
const key = pk => ({ pk: { S: pk }, sk: { S: "STATE" } });

// Inputs come from strong reads taken after the old admission window closes.
// The caller must separately establish that no manual transfer already occurred.
export function alphaPilotReconciliation(pilotRow, budgetRow) {
  const revision = Number(pilotRow?.revision?.N);
  const version = Number(budgetRow?.version?.N);
  const spent = Number(budgetRow?.spent?.N);
  const reserved = Number(budgetRow?.reserved?.N);
  const state = JSON.parse(pilotRow?.state?.S ?? "null");
  if (!Number.isSafeInteger(revision) || revision < 1 || !Number.isSafeInteger(version) || version < 1 ||
      !state || state.reserved !== 0 || !state.leases || Array.isArray(state.leases) ||
      typeof state.leases !== "object" || Object.keys(state.leases).length ||
      ![state.spent, spent, reserved].every(value => Number.isSafeInteger(value) && value >= 0) ||
      budgetRow[marker] || budgetRow.paused?.BOOL || state.spent + spent + reserved > monthlyBudgetMicros) {
    throw Error("Alpha pilot reconciliation is unsafe or already recorded.");
  }
  const table = alphaMonthlyBindings.table;
  return {
    TransactItems: [
      { ConditionCheck: { TableName: table, Key: key(pilot),
        ConditionExpression: "revision = :pilotRevision", ExpressionAttributeValues: { ":pilotRevision": number(revision) } } },
      { Update: { TableName: table, Key: key("NAVIGATOR#BUDGET#" + month),
        ConditionExpression: "#v = :version AND attribute_not_exists(#receipt)",
        UpdateExpression: "SET spent = spent + :charge, #v = #v + :one, #receipt = :receipt",
        ExpressionAttributeNames: { "#v": "version", "#receipt": marker },
        ExpressionAttributeValues: {
          ":version": number(version), ":charge": number(state.spent), ":one": number(1),
          ":receipt": { M: { pilotRevision: number(revision), charged: number(state.spent) } }
        } } }
    ]
  };
}
