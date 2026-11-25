import assert from "node:assert/strict";
import test from "node:test";
import { alphaMonthlyBindings } from "./alpha-monthly-runtime.mjs";
import { productionApi, productionOrigin, productionTable, productionSigningParameter, productionModelParameter } from "./production/runtime.mjs";
const productionBindings = { api: productionApi, origin: productionOrigin, table: productionTable,
  signing: productionSigningParameter, modelKey: productionModelParameter, cookie: "__Host-forecasting-prod", ledger: "FORECASTING#PROD" };
import { forecastingQuotaRuntime } from "./forecasting-quota-runtime.mjs";
import { advisorRoute, advisorSessionRoute } from "./management-advisor.js";

const time = Date.UTC(2026, 10, 25, 12);
const payload = JSON.stringify({
  version: 1, objective: "Review staffing", variable: { name: "Orders", units: "orders" },
  forecast: { method: "moving", frequency: "monthly", horizon: 1,
    reference: { period: 12, value: 80, kind: "actual" }, change: { difference: 10, percent: 12.5 },
    keyPeriods: [{ lead: 1, period: 13, base: 90, low: null, high: null }] },
  historicalPatterns: null, seasonalEffects: null, accuracy: [], limitations: ["missing_historical_accuracy"]
});

for (const [environment, stage] of [["alpha", alphaMonthlyBindings], ["production", productionBindings]]) {
  test(environment + " quota-only transport preserves limits, guest and master without reading money", async () => {
    let now = time, open = true, failTransport = false, calls = 0;
    let item = { revision: { N: "1" }, state: { S: '{"day":"2026-11-25","requests":{},"leases":{}}' } };
    const quotaKey = stage.ledger + "#QUOTA";
    const handler = forecastingQuotaRuntime({
      environment, mode: "live", now: () => now,
      async getItem({ TableName, Key, ConsistentRead }) {
        assert.equal(TableName, stage.table);
        assert.equal(ConsistentRead, true);
        if (Key.pk.S === "AI#CONFIG") return { Item: { suspended: { BOOL: !open }, revision: { N: "1" } } };
        assert.equal(Key.pk.S, quotaKey);
        return { Item: structuredClone(item) };
      },
      async putItem({ Item, ExpressionAttributeValues }) {
        assert.equal(Item.pk.S, quotaKey);
        assert.equal(item.revision.N, ExpressionAttributeValues[":expected"].N);
        item = Item;
      },
      transactWrite: () => assert.fail("Financial transaction cannot be used."),
      async getParameter({ Name }) {
        assert.ok([stage.signing, stage.modelKey].includes(Name));
        return { Parameter: { Name, Type: "SecureString", Value: Name === stage.signing ? "ab".repeat(32) : "sk-" + "a".repeat(24) } };
      },
      async fetcher(url, options) {
        calls++;
        assert.equal(url, "https://api.openai.com/v1/responses");
        const body = JSON.parse(options.body);
        assert.equal(body.max_output_tokens, 512);
        assert.equal(body.model, "gpt-6-luna");
        assert.equal(body.store, false);
        if (failTransport) throw Error("Test transport failure");
        return Response.json({ status: "completed", usage: { input_tokens: 1, output_tokens: 1 },
          output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: "Plan staffing against confirmed work." }] }] });
      }
    });
    const event = (path, body = "{}", headers = {}) => ({
      version: "2.0", rawPath: path, routeKey: "POST " + path,
      requestContext: { apiId: stage.api, stage: "$default", http: { method: "POST", sourceIp: "192.0.2.91" } },
      headers: { origin: stage.origin, "content-type": "application/json", ...headers }, body
    });
    assert.equal((await handler(event(advisorSessionRoute, "{}", { origin: "https://example.com" }))).statusCode, 403);
    const session = await handler(event(advisorSessionRoute));
    assert.equal(session.statusCode, 200);
    assert.ok(session.cookies[0].startsWith(stage.cookie + "="));
    const cookie = { cookie: session.cookies[0].split(";")[0] };
    assert.equal((await handler(event(advisorRoute, payload))).statusCode, 401);
    assert.equal((await handler(event(advisorRoute, "x".repeat(4097), cookie))).statusCode, 413);
    open = false;
    assert.equal((await handler(event(advisorRoute, payload, cookie))).statusCode, 503);
    assert.equal(calls, 0);
    open = true;
    failTransport = true;
    assert.equal((await handler(event(advisorRoute, payload, cookie))).statusCode, 503);
    assert.equal((await handler(event(advisorRoute, payload, cookie))).statusCode, 429);
    assert.equal(calls, 1);
    now += 35_000;
    failTransport = false;
    const response = await handler(event(advisorRoute, payload, cookie));
    assert.equal(response.statusCode, 200);
    assert.equal(JSON.parse(response.body).draft, "Plan staffing against confirmed work.");
    assert.deepEqual(Object.keys(JSON.parse(item.state.S)).sort(), ["day", "leases", "requests"]);
    assert.equal(calls, 2);
  });
}
