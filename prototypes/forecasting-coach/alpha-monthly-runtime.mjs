import { sharedModelParameter, signingParameter } from "./alpha-advisor-runtime.mjs";
import { guestCookie } from "./alpha-advisor-guest.mjs";
import { productionRuntime } from "./production/runtime.mjs";

export const alphaMonthlyBindings = Object.freeze({
  origin: "https://d6owpirihdsus.cloudfront.net",
  api: "8qmgd1ghdi",
  table: "decisiontree-alpha-staging-Data-JH4B4OFXWER5",
  signing: signingParameter,
  modelKey: sharedModelParameter,
  cookie: guestCookie,
  ledger: "FORECASTING#ALPHA",
  verificationLedger: "FORECASTING#ALPHA#VERIFY",
  requireMonthAdvance: true,
  allowSharedProbe: true
});

export function alphaMonthlyRuntime(dependencies) {
  return productionRuntime({ ...dependencies, bindings: alphaMonthlyBindings });
}
