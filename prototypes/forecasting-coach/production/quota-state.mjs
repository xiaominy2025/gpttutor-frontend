import { advisorLimits } from "../advisor-request.mjs";

const leaseLifetimeMs = 35_000;
const record = value => value && typeof value === "object" && !Array.isArray(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const token = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(value) &&
  !["__proto__", "constructor", "prototype"].includes(value);

function verifyCounters(requests, day) {
  if (!record(requests) || !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      Object.entries(requests).some(([key, value]) => {
        if (key === "global" || key.startsWith("ip/")) return !integer(value);
        return !key.startsWith("actor/") || !record(value) || !integer(value.count) || !integer(value.recent) ||
          !integer(value.minute) || value.minute > 144_000_000_000 ||
          new Date(value.minute * 60_000).toISOString().slice(0, 10) !== day;
      })) throw Error("Invalid Forecasting quotas.");
}

export function carryQuotaCounters(legacy, day) {
  if (!record(legacy) || typeof legacy.day !== "string" || legacy.day > day) throw Error("Invalid source quota day.");
  verifyCounters(legacy.requests, legacy.day);
  return { day, requests: legacy.day === day ? structuredClone(legacy.requests) : {}, leases: {} };
}

export function forecastingQuota(store, key) {
  async function update(change) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const prior = await store.read(key);
      if (!prior || !integer(prior.revision) || prior.revision < 1 || !record(prior.value)) {
        throw Error("Forecasting quotas are unavailable.");
      }
      const state = prior.value;
      verifyCounters(state.requests, state.day);
      if (!record(state.leases) || Object.values(state.leases).some(lease =>
        !token(lease?.actor) || !integer(lease.expires))) throw Error("Invalid Forecasting concurrency state.");
      const next = change(state);
      if (!next) return false;
      if (await store.replace(key, prior.revision, next)) return true;
    }
    throw Error("Forecasting quota contention.");
  }
  return {
    async admit({ actor, ip, id, time }) {
      if (![actor, ip, id].every(token) || !integer(time) || time > 8_640_000_000_000_000 - leaseLifetimeMs) {
        throw Error("Invalid Forecasting admission.");
      }
      const day = new Date(time).toISOString().slice(0, 10);
      const minute = Math.floor(time / 60_000);
      return update(state => {
        if (day < state.day || Object.hasOwn(state.leases, id)) return null;
        const requests = day === state.day ? state.requests : {};
        const actorKey = "actor/" + actor, ipKey = "ip/" + ip;
        const guest = requests[actorKey] ?? { count: 0, minute, recent: 0 };
        const recent = guest.minute === minute ? guest.recent : 0;
        const leases = Object.fromEntries(Object.entries(state.leases).filter(([, lease]) => lease.expires > time));
        const active = Object.values(leases);
        if (guest.minute > minute || guest.count >= advisorLimits.daily || recent >= advisorLimits.perMinute ||
            (requests[ipKey] ?? 0) >= advisorLimits.ipDaily || (requests.global ?? 0) >= advisorLimits.globalDaily ||
            active.length >= advisorLimits.concurrent || active.some(lease => lease.actor === actor)) return null;
        return { day,
          requests: { ...requests, [actorKey]: { count: guest.count + 1, minute, recent: recent + 1 },
            [ipKey]: (requests[ipKey] ?? 0) + 1, global: (requests.global ?? 0) + 1 },
          leases: { ...leases, [id]: { actor, expires: time + leaseLifetimeMs } }
        };
      });
    },
    async release(id) {
      if (!token(id)) throw Error("Invalid Forecasting lease identifier.");
      return update(state => {
        if (!Object.hasOwn(state.leases, id)) return null;
        const leases = { ...state.leases };
        delete leases[id];
        return { ...state, leases };
      });
    }
  };
}
