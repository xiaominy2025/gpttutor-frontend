import assert from "node:assert/strict";
import test from "node:test";
import { carryQuotaCounters, forecastingQuota } from "./quota-state.mjs";
import { quotaSeedTransaction } from "../forecasting-quota-migration.mjs";

const now = Date.UTC(2026, 10, 25, 12);
const day = "2026-11-25";
const fixture = (value = { day, requests: {}, leases: {} }) => {
  let row = { revision: 1, value };
  const quota = forecastingQuota({
    read: async () => structuredClone(row),
    replace: async (key, revision, next) => {
      assert.equal(key, "test");
      if (row?.revision !== revision) return false;
      row = { revision: revision + 1, value: next };
      return true;
    }
  }, "test");
  return { quota, state: () => row.value, remove: () => { row = null; },
    admit: (id, actor, ip = "network", time = now) => quota.admit({ id, actor, ip, time }) };
};

test("carry all current-day abuse counters and exclude legacy financial state", async () => {
  const requests = { global: 99, "ip/network": 20, "actor/one": { count: 5, minute: now / 60_000, recent: 2 } };
  const seed = carryQuotaCounters({ day, requests, leases: { historic: {} }, months: { spent: 1 }, paused: true }, day);
  assert.deepEqual(seed, { day, requests, leases: {} });
  assert.deepEqual(carryQuotaCounters(seed, "2026-11-26").requests, {});
  assert.throws(() => carryQuotaCounters(seed, "2026-11-24"), /source quota day/);
  const f = fixture(seed);
  assert.equal(await f.admit("ip-block", "two"), false);
  assert.equal(await f.admit("guest-block", "one", "other"), false);
  assert.equal(await f.admit("last", "two", "other"), true);
  assert.equal(await f.admit("global-block", "three", "third"), false);
});

test("migration transaction only reads the source revision and creates quota rows", () => {
  const source = { pk: { S: "FORECASTING#ALPHA" }, sk: { S: "STATE" }, revision: { N: "3" },
    state: { S: JSON.stringify({ day, requests: { global: 42 }, reserved: 512, leases: { historic: {} } }) } };
  const [guard, live, verify] = quotaSeedTransaction("alpha", source, day).TransactItems;
  assert.equal(guard.ConditionCheck.ExpressionAttributeValues[":revision"].N, "3");
  assert.equal(live.Put.Item.pk.S, "FORECASTING#ALPHA#QUOTA");
  assert.equal(live.Put.ConditionExpression, "attribute_not_exists(pk)");
  assert.deepEqual(JSON.parse(live.Put.Item.state.S), { day, requests: { global: 42 }, leases: {} });
  assert.equal(verify.Put.Item.pk.S, "FORECASTING#ALPHA#QUOTA#VERIFY");
  assert.throws(() => quotaSeedTransaction("production", source, day), /source revision/);
});

test("CAS preserves global and per-guest concurrency, with replay-safe release and expiration", async () => {
  const f = fixture();
  const results = await Promise.all([f.admit("first", "guest1"), f.admit("second", "guest2"), f.admit("third", "guest3")]);
  assert.equal(results.filter(Boolean).length, 2);
  const [owner] = Object.values(f.state().leases);
  assert.equal(await f.admit("same-guest", owner.actor), false);
  assert.equal(await f.admit("late", "guest3", "network", now + 34_999), false);
  assert.equal(await f.admit("after-expiry", "guest3", "network", now + 35_000), true);
  assert.equal(await f.admit("after-expiry", "guest4", "other", now + 35_000), false);
  assert.equal(await f.quota.release("after-expiry"), true);
  assert.equal(await f.quota.release("after-expiry"), false);
});

test("minute caps and carried-over in-flight leases survive UTC daily rollover", async () => {
  const f = fixture();
  for (const id of ["one", "two"]) {
    assert.equal(await f.admit(id, "guest"), true);
    assert.equal(await f.quota.release(id), true);
  }
  assert.equal(await f.admit("third", "guest"), false);
  const lastMinute = Date.UTC(2026, 10, 25, 23, 59, 59), nextDay = lastMinute + 1000;
  assert.equal(await f.admit("last", "guest", "network", lastMinute), true);
  assert.equal(await f.admit("same-actor", "guest", "network", nextDay), false);
  assert.equal(await f.admit("new-actor", "newguest", "network", nextDay), true);
  assert.equal(f.state().requests.global, 1);
  assert.equal(await f.admit("stale", "other", "network", lastMinute), false);
  f.remove();
  await assert.rejects(f.admit("absent", "newguest", "network", nextDay), /unavailable/);
});
