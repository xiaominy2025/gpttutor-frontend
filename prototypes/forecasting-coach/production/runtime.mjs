import { createForecastingAdvisor } from "../alpha-advisor.mjs";
import { alphaAdvisorGateway } from "../alpha-advisor-gateway.mjs";
import { forecastingGuestSession } from "../alpha-advisor-guest.mjs";
import { boundAdvisorInputTokens, openAIAdvisorProvider, openAIQuotaProvider } from "../alpha-advisor-provider.mjs";
import { advisorRoute, advisorSessionRoute } from "../management-advisor.js";
import { monthlyLedger, productionLedgerKey, verificationLedgerKey } from "./monthly-ledger.mjs";
import { productionDynamoStore } from "./dynamo-store.mjs";
import { forecastingQuota } from "./quota-state.mjs";

export const productionOrigin = "https://www.engentlabs.com";
export const productionApi = "eoszayfkqd";
export const productionTable = "decisiontree-prod-data";
export const productionSigningParameter = "/forecasting-prod/hmac-secret";
export const productionModelParameter = "/decisionnavigator-prod/openai-api-key";
export const productionBindings = Object.freeze({ origin: productionOrigin, api: productionApi, table: productionTable,
  signing: productionSigningParameter, modelKey: productionModelParameter, cookie: "__Host-forecasting-prod",
  ledger: productionLedgerKey, verificationLedger: verificationLedgerKey });

export function productionRuntime({ mode, expectedViewerIp, startsAt, endsAt, getItem, putItem, transactWrite, getParameter,
  fetcher, now = Date.now, bindings = productionBindings } = {}) {
  const { origin, api, table, signing, modelKey, cookie, requireMonthAdvance, quotaOnly } = bindings;
  const unavailable = alphaAdvisorGateway(createForecastingAdvisor(), { origin });
  const sharedProbe = mode === "verify-shared" && bindings.allowSharedProbe === true;
  if (!sharedProbe && !["verify", "canary", "live"].includes(mode)) return unavailable;
  const verification = mode === "verify", canary = mode === "canary" || sharedProbe;
  const restricted = mode !== "live";
  if (restricted && (!expectedViewerIp || !Number.isSafeInteger(startsAt) || !Number.isSafeInteger(endsAt) ||
      endsAt <= startsAt || endsAt - startsAt > 300_000)) return unavailable;
  const available = () => !restricted || (now() >= startsAt && now() < endsAt);
  const partition = verification ? bindings.verificationLedger : bindings.ledger;
  const store = productionDynamoStore({ tableName: table,
    partition, getItem, putItem, transactWrite, requireMonthAdvance,
    sharedBudget: !verification && !quotaOnly });
  const quota = quotaOnly ? forecastingQuota(store, partition) : undefined;
  const ledger = quotaOnly ? undefined : monthlyLedger(store, { key: partition, verification, canary, sharedBudget: !verification });
  let session;
  async function secureParameter(Name) {
    const { Parameter } = await getParameter({ Name, WithDecryption: true });
    if (Parameter?.Name !== Name || Parameter.Type !== "SecureString" ||
        typeof Parameter.Value !== "string") throw Error("Production credential unavailable.");
    return Parameter.Value;
  }
  const provider = verification || sharedProbe ? {
    async plan() { return { inputBound: 1, ...(!quotaOnly && { reservation: 512 }) }; },
    async prepare() {
      return async () => ({ draft: sharedProbe ? "Alpha shared verification fixture. No model request was made." :
        "Production verification fixture. No model request was made.",
        ...(!quotaOnly && { cost: 0 }), inputTokens: 0, outputTokens: 0 });
    }
  } : (quotaOnly ? openAIQuotaProvider : openAIAdvisorProvider)({
    model: "gpt-6-luna", ...(!quotaOnly && { inputRate: 125_000, outputRate: 500_000 }),
    boundInputTokens: boundAdvisorInputTokens, fetcher,
    async readCredential() {
      const key = await secureParameter(modelKey);
      if (!/^sk-[A-Za-z0-9_-]{20,}$/.test(key)) throw Error("Unexpected production credential format.");
      return key;
    }
  });
  async function masterAllows() {
    const signal = AbortSignal.timeout(2000);
    try {
      const { Item } = await getItem({ TableName: table, Key: { pk: { S: "AI#CONFIG" }, sk: { S: "STATE" } },
        ConsistentRead: true, ProjectionExpression: "suspended, revision" }, { abortSignal: signal });
      const revision = Number(Item?.revision?.N);
      return !signal.aborted && Item?.suspended?.BOOL === false && Number.isSafeInteger(revision) && revision > 0;
    } catch { return false; }
  }
  return async event => {
    const context = event.requestContext;
    if (!available() || context?.apiId !== api || context.stage !== "$default" ||
        ![advisorRoute, advisorSessionRoute].includes(event.rawPath) || event.routeKey !== "POST " + event.rawPath ||
        context.http?.method !== "POST" || (restricted && context.http.sourceIp !== expectedViewerIp)) return unavailable(event);
    try {
      session ??= secureParameter(signing).then(secret => {
        if (!/^[a-f0-9]{64}$/i.test(secret)) throw Error("Unexpected production signing key format.");
        return forecastingGuestSession(Buffer.from(secret, "hex"), now, cookie);
      });
      const guestSession = await session;
      const handler = createForecastingAdvisor({ enabled: true, providerBlocked: false, origin,
        guestSession, masterAllows, ledger, quota, provider, now, available });
      return await alphaAdvisorGateway(handler, { origin,
        trustedViewerIp: trusted => trusted.requestContext.http.sourceIp })(event);
    } catch {
      session = undefined;
      return unavailable(event);
    }
  };
}
