import assert from "node:assert/strict";
import test from "node:test";
import { alphaMonthlyBindings as alpha, alphaMonthlyRuntime } from "./alpha-monthly-runtime.mjs";
import { sharedBudgetWrite } from "./production/shared-budget.mjs";
import { advisorSessionRoute } from "./management-advisor.js";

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

test("Forecasting Alpha can never bootstrap or reset a missing shared month", async () => {
  await assert.rejects(sharedBudgetWrite({ tableName: alpha.table,
    allowBudgetCreate: alpha.allowBudgetCreate, month: "2026-12", id: "fixture",
    minute: Date.UTC(2026, 11, 1) / 60_000, reservation: 512,
    async getItem({ Key, ConsistentRead }) {
      assert.equal(Key.pk.S, "NAVIGATOR#BUDGET#2026-12");
      assert.equal(ConsistentRead, true);
      return {};
    }
  }), /Missing previously used production budget/);
});
