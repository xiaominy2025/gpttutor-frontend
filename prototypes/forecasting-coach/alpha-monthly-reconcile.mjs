import { monthlyBudgetMicros } from "./production/monthly-ledger.mjs";
import { alphaMonthlyBindings } from "./alpha-monthly-runtime.mjs";

const month = "2026-11";
const pilot = "FORECASTING#PILOT#alpha-20261122";
const marker = "forecastingPilot20261122";
const number = value => ({ N: String(value) });
const key = pk => ({ pk: { S: pk }, sk: { S: "STATE" } });

// Inputs come from strong reads taken after the old admission window closes.
// Charge only when the operator has established that no manual transfer occurred.
export function alphaPilotReconciliation(pilotRow, budgetRow, disposition = "hold") {
  const revision = Number(pilotRow?.revision?.N);
  const version = Number(budgetRow?.version?.N);
  const spent = Number(budgetRow?.spent?.N);
  const reserved = Number(budgetRow?.reserved?.N);
  const state = JSON.parse(pilotRow?.state?.S ?? "null");
  if (!["hold", "charge"].includes(disposition) ||
      !Number.isSafeInteger(revision) || revision < 1 || !Number.isSafeInteger(version) || version < 1 ||
      !state || state.reserved !== 0 || !state.leases || Array.isArray(state.leases) ||
      typeof state.leases !== "object" || Object.keys(state.leases).length ||
      ![state.spent, spent, reserved].every(value => Number.isSafeInteger(value) && value >= 0) ||
      state.spent === 0 ||
      budgetRow[marker] || budgetRow.paused?.BOOL || !budgetRow.leases?.M ||
      Object.hasOwn(budgetRow.leases.M, marker) || state.spent + spent + reserved > monthlyBudgetMicros) {
    throw Error("Alpha pilot reconciliation is unsafe or already recorded.");
  }
  const table = alphaMonthlyBindings.table;
  const hold = disposition === "hold";
  return {
    TransactItems: [
      { ConditionCheck: { TableName: table, Key: key(pilot),
        ConditionExpression: "revision = :pilotRevision", ExpressionAttributeValues: { ":pilotRevision": number(revision) } } },
      { Update: { TableName: table, Key: key("NAVIGATOR#BUDGET#" + month),
        ConditionExpression: "#v = :version AND attribute_not_exists(#receipt)",
        UpdateExpression: hold
          ? "SET #balance = #balance + :amount, #leases.#receipt = :amount, #v = #v + :one, #receipt = :receipt"
          : "SET #balance = #balance + :amount, #v = #v + :one, #receipt = :receipt",
        ExpressionAttributeNames: { "#v": "version", "#receipt": marker, "#balance": hold ? "reserved" : "spent",
          ...(hold ? { "#leases": "leases" } : {}) },
        ExpressionAttributeValues: {
          ":version": number(version), ":amount": number(state.spent), ":one": number(1),
          ":receipt": { M: { pilotRevision: number(revision), amount: number(state.spent), disposition: { S: disposition } } }
        } } }
    ]
  };
}
