import assert from "node:assert/strict";
import test from "node:test";
import { alphaMonthlyBindings as alpha, alphaMonthlyRuntime } from "./alpha-monthly-runtime.mjs";
import { sharedBudgetWrite } from "./production/shared-budget.mjs";
import { advisorRoute, advisorSessionRoute } from "./management-advisor.js";
import { alphaPilotReconciliation } from "./alpha-monthly-reconcile.mjs";

test("Alpha monthly live mode honors its existing origin, guest cookie and master without pilot dates", async () => {
  let master = false, calls = 0;
  const handler = alphaMonthlyRuntime({
    mode: "live", now: () => Date.UTC(2026, 11, 30),
    async getParameter({ Name }) {
      assert.equal(Name, alpha.signing);
      return { Parameter: { Name, Type: "SecureString", Value: "ab".repeat(32) } };
    },
    async getItem({ TableName, Key, ConsistentRead }) {
      calls++;
      assert.equal(TableName, alpha.table);
      assert.equal(Key.pk.S, "AI#CONFIG");
      assert.equal(ConsistentRead, true);
      return { Item: { suspended: { BOOL: !master }, revision: { N: "11" } } };
    },
    fetcher: () => assert.fail("bootstrap must not contact the provider")
  });
  const event = {
    version: "2.0", rawPath: advisorSessionRoute, routeKey: "POST " + advisorSessionRoute,
    requestContext: { apiId: alpha.api, stage: "$default", http: { method: "POST", sourceIp: "192.0.2.91" } },
    headers: { origin: alpha.origin, "content-type": "application/json" }, body: "{}"
  };
  assert.equal((await handler(event)).statusCode, 503);
  master = true;
  const accepted = await handler(event);
  assert.equal(accepted.statusCode, 200);
  assert.match(accepted.cookies[0], /^__Host-forecasting-alpha=/);
  assert.equal((await handler({ ...event, headers: { ...event.headers, origin: "https://www.engentlabs.com" } })).statusCode, 403);
  assert.equal((await handler({ ...event, requestContext: { ...event.requestContext, apiId: "eoszayfkqd" } })).statusCode, 503);
  assert.equal(calls, 2);
});

test("pilot spending transfer is revision-bound, atomic and refuses an existing marker or outstanding hold", () => {
  const pilot = { revision: { N: "45" }, state: { S: JSON.stringify({ spent: 2585, reserved: 0, leases: {} }) } };
  const budget = { version: { N: "34" }, spent: { N: "4402" }, reserved: { N: "0" }, paused: { BOOL: false }, leases: { M: {} } };
  const [check, write] = alphaPilotReconciliation(pilot, budget).TransactItems;
  assert.equal(check.ConditionCheck.ExpressionAttributeValues[":pilotRevision"].N, "45");
  assert.equal(write.Update.ExpressionAttributeValues[":amount"].N, "2585");
  assert.equal(write.Update.ExpressionAttributeNames["#balance"], "reserved");
  assert.match(write.Update.UpdateExpression, /#leases\.#receipt = :amount/);
  assert.equal(write.Update.ExpressionAttributeValues[":receipt"].M.disposition.S, "hold");
  assert.equal(alphaPilotReconciliation(pilot, budget, "charge").TransactItems[1].Update.ExpressionAttributeNames["#balance"], "spent");
  assert.equal(write.Update.ExpressionAttributeValues[":version"].N, "34");
  assert.match(write.Update.ConditionExpression, /attribute_not_exists/);
  assert.throws(() => alphaPilotReconciliation(pilot, { ...budget, forecastingPilot20261122: {} }), /unsafe/);
  assert.throws(() => alphaPilotReconciliation({ ...pilot, state: { S: '{"spent":2585,"reserved":512,"leases":{"hold":{}}}' } }, budget), /unsafe/);
});

test("Forecasting Alpha denies an absent current month without evidence of rollover", async () => {
  await assert.rejects(sharedBudgetWrite({ tableName: alpha.table,
    allowBudgetCreate: !alpha.requireMonthAdvance, month: "2026-12", id: "fixture",
    minute: Date.UTC(2026, 11, 1) / 60_000, reservation: 512,
    async getItem({ Key, ConsistentRead }) {
      assert.equal(Key.pk.S, "NAVIGATOR#BUDGET#2026-12");
      assert.equal(ConsistentRead, true);
      return {};
    }
  }), /Missing previously used production budget/);
});

test("restricted Alpha shared probe exercises real ledger code without provider access", async () => {
  const start = Date.UTC(2026, 10, 25), ip = "192.0.2.91";
  const rows = new Map([
    [alpha.ledger, { revision: { N: "1" }, state: { S: JSON.stringify({
      day: "2026-11-25", months: { "2026-11": { spent: 0, reserved: 0 } },
      requests: {}, leases: {}, paused: false, canaryUsed: false
    }) } }],
    ["NAVIGATOR#BUDGET#2026-11", { pk: { S: "NAVIGATOR#BUDGET#2026-11" }, sk: { S: "STATE" },
      spent: { N: "4402" }, reserved: { N: "2585" }, version: { N: "35" },
      expiresAt: { N: "1799088420" }, leases: { M: { forecastingPilot20261122: { N: "2585" } } } }]
  ]);
  let transactions = 0;
  const handler = alphaMonthlyRuntime({
    mode: "verify-shared", now: () => start, startsAt: start, endsAt: start + 60_000, expectedViewerIp: ip,
    async getParameter({ Name }) {
      assert.equal(Name, alpha.signing);
      return { Parameter: { Name, Type: "SecureString", Value: "ab".repeat(32) } };
    },
    async getItem({ TableName, Key, ConsistentRead }) {
      assert.equal(TableName, alpha.table);
      assert.equal(ConsistentRead, true);
      return { Item: Key.pk.S === "AI#CONFIG" ? { suspended: { BOOL: false }, revision: { N: "11" } } :
        structuredClone(rows.get(Key.pk.S)) };
    },
    async transactWrite({ TransactItems }) {
      assert.equal(TransactItems.length, 2);
      for (const { Put } of TransactItems) rows.set(Put.Item.pk.S, structuredClone(Put.Item));
      transactions++;
    },
    fetcher: () => assert.fail("Provider fixture must not dispatch")
  });
  const event = (path, body = "{}", cookie, sourceIp = ip) => ({
    version: "2.0", rawPath: path, routeKey: "POST " + path,
    requestContext: { apiId: alpha.api, stage: "$default", http: { method: "POST", sourceIp } },
    headers: { origin: alpha.origin, "content-type": "application/json", ...(cookie && { cookie }) }, body
  });
  assert.equal((await handler(event(advisorSessionRoute, "{}", null, "192.0.2.92"))).statusCode, 503);
  const ready = await handler(event(advisorSessionRoute));
  const cookie = ready.cookies[0].split(";")[0];
  const payload = JSON.stringify({
    version: 1, objective: "Review staffing", variable: { name: "Orders", units: "orders" },
    forecast: { method: "moving", frequency: "monthly", horizon: 1,
      reference: { period: 12, value: 80, kind: "actual" }, change: { difference: 10, percent: 12.5 },
      keyPeriods: [{ lead: 1, period: 13, base: 90, low: null, high: null }] },
    historicalPatterns: null, seasonalEffects: null, accuracy: [], limitations: ["missing_historical_accuracy"]
  });
  assert.equal((await handler(event(advisorRoute, payload, cookie))).statusCode, 200);
  assert.equal((await handler(event(advisorRoute, payload, cookie))).statusCode, 429);
  assert.equal(transactions, 2);
  const shared = rows.get("NAVIGATOR#BUDGET#2026-11");
  assert.equal(shared.spent.N, "4402");
  assert.equal(shared.reserved.N, "2585");
  assert.deepEqual(shared.leases.M, { forecastingPilot20261122: { N: "2585" } });
});
