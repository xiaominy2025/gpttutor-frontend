import { alphaMonthlyBindings } from "./alpha-monthly-runtime.mjs";
import { productionBindings, productionRuntime } from "./production/runtime.mjs";

const bindings = Object.freeze({ alpha: alphaMonthlyBindings, production: productionBindings });

export function forecastingQuotaRuntime({ environment, ...dependencies } = {}) {
  if (!Object.hasOwn(bindings, environment)) throw Error("Invalid Forecasting stage.");
  const stage = bindings[environment];
  return productionRuntime({ ...dependencies,
    mode: ["verify", "live"].includes(dependencies.mode) ? dependencies.mode : "off",
    bindings: { ...stage, allowSharedProbe: false, quotaOnly: true,
      ledger: stage.ledger + "#QUOTA", verificationLedger: stage.ledger + "#QUOTA#VERIFY" }
  });
}
