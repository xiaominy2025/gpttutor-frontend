import { advisorLimits, advisorRequestHandler } from "./advisor-request.mjs";

export const pilotLimits = Object.freeze({
  ...advisorLimits, durationMs: 48 * 60 * 60 * 1000, budgetMicros: 1_000_000
});

// Store reads must be strongly consistent. replace is a conditional write against
// the read revision (including conditional create on null), for one pilot record.
export function forecastingLedger(store, pilotId, { admissionLimit = Infinity } = {}) {
  if (!/^[a-z0-9-]{1,48}$/.test(pilotId)) throw new Error("Invalid pilot identifier.");
  const key = "FORECASTING#PILOT#" + pilotId;
  async function update(change) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const prior = await store.read(key);
      const state = prior?.value ?? { spent: 0, reserved: 0, requests: {}, leases: {} };
      const next = change(state);
      if (!next) return false;
      if (await store.replace(key, prior?.revision ?? null, next)) return true;
    }
    throw new Error("Forecasting ledger contention.");
  }
  return {
    async admit({ actor, ip, day, minute, reservation, id }) {
      if (!Number.isSafeInteger(reservation) || reservation <= 0) throw new Error("Invalid reservation.");
      if (!actor || !ip || !Number.isSafeInteger(minute)) throw new Error("Missing guest quota identifiers.");
      return update(state => {
        const actorSlot = day + "/actor/" + actor;
        const ipSlot = day + "/ip/" + ip;
        const globalSlot = day + "/global";
        const guest = state.requests[actorSlot] ?? { count: 0, minute: -1, recent: 0 };
        const recent = guest.minute === minute ? guest.recent : 0;
        const leases = Object.values(state.leases);
        if (state.paused || (state.admissions ?? 0) >= admissionLimit ||
            state.spent + state.reserved + reservation > pilotLimits.budgetMicros ||
            guest.count >= pilotLimits.daily || recent >= pilotLimits.perMinute ||
            (state.requests[ipSlot] ?? 0) >= pilotLimits.ipDaily ||
            (state.requests[globalSlot] ?? 0) >= pilotLimits.globalDaily || leases.length >= pilotLimits.concurrent ||
            leases.some(lease => lease.actor === actor) || Object.hasOwn(state.leases, id)) return null;
        return {
          ...state, admissions: (state.admissions ?? 0) + 1, reserved: state.reserved + reservation,
          requests: { ...state.requests, [actorSlot]: { count: guest.count + 1, minute, recent: recent + 1 },
            [ipSlot]: (state.requests[ipSlot] ?? 0) + 1, [globalSlot]: (state.requests[globalSlot] ?? 0) + 1 },
          leases: { ...state.leases, [id]: { actor, reservation } }
        };
      });
    },
    async settle(id, cost, pause = false) {
      if (!Number.isSafeInteger(cost) || cost < 0) throw new Error("Invalid model charge.");
      return update(state => {
        const lease = state.leases[id];
        if (!lease) return null;
        const leases = { ...state.leases };
        delete leases[id];
        return {
          ...state, leases, spent: state.spent + cost, reserved: state.reserved - lease.reservation,
          paused: Boolean(state.paused || pause || cost > lease.reservation)
        };
      });
    }
  };
}

// viewerIp must come from the verified deployment boundary, never a request header.
export function createAlphaAdvisor({
  enabled = false, providerBlocked = true, origin, startsAt, endsAt,
  guestSession, masterAllows, ledger, provider, now = Date.now
} = {}) {
  const configured = Number.isSafeInteger(startsAt) && Number.isSafeInteger(endsAt) &&
    endsAt > startsAt && endsAt - startsAt <= pilotLimits.durationMs && startsAt % 86_400_000 === 0;
  return createForecastingAdvisor({ enabled: enabled && configured, providerBlocked, origin, guestSession,
    masterAllows, ledger, provider, now, available: () => now() >= startsAt && now() < endsAt });
}

export function createForecastingAdvisor({ ledger, provider, ...options } = {}) {
  const admission = {
    async admit({ actor, ip, time, id }, plan) {
      if (!Number.isSafeInteger(plan.reservation) || plan.reservation <= 0) throw Error("Invalid reservation.");
      return ledger.admit({ actor, ip, id, day: new Date(time).toISOString().slice(0, 10),
        minute: Math.floor(time / 60_000), reservation: plan.reservation });
    },
    cancel: id => ledger.settle(id, 0),
    async complete(id, result, plan, exceeded) {
      return await ledger.settle(id, result.cost, exceeded) && result.cost <= plan.reservation;
    }
  };
  return advisorRequestHandler({ ...options, admission, provider });
}
