import { alphaMonthlyBindings } from "./alpha-monthly-runtime.mjs";
import { productionTable } from "./production/runtime.mjs";
import { carryQuotaCounters } from "./production/quota-state.mjs";

const targets = Object.freeze({ alpha: alphaMonthlyBindings, production: { table: productionTable, ledger: "FORECASTING#PROD" } });
const key = pk => ({ pk: { S: pk }, sk: { S: "STATE" } });

// Operator only. Call after the old alias has been quiesced and drained.
export function quotaSeedTransaction(environment, source, utcDay) {
  if (!Object.hasOwn(targets, environment)) throw Error("Unknown Forecasting stage.");
  const { table: TableName, ledger } = targets[environment];
  const revision = Number(source?.revision?.N);
  if (source?.pk?.S !== ledger || source?.sk?.S !== "STATE" || !Number.isSafeInteger(revision) || revision < 1) {
    throw Error("Invalid Forecasting source revision.");
  }
  const next = carryQuotaCounters(JSON.parse(source.state.S), utcDay);
  const live = ledger + "#QUOTA";
  const verify = { day: next.day, requests: {}, leases: {} };
  const seed = (partition, value) => ({ Put: {
    TableName,
    Item: { ...key(partition), revision: { N: "1" }, state: { S: JSON.stringify(value) } },
    ConditionExpression: "attribute_not_exists(pk)"
  } });
  return { TransactItems: [
    { ConditionCheck: { TableName, Key: key(ledger), ConditionExpression: "revision = :revision",
      ExpressionAttributeValues: { ":revision": { N: String(revision) } } } },
    seed(live, next), seed(live + "#VERIFY", verify)
  ] };
}
