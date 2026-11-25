import { advisorRequestHandler } from "./advisor-request.mjs";
import { alphaAdvisorGateway } from "./alpha-advisor-gateway.mjs";
import { forecastingGuestSession } from "./alpha-advisor-guest.mjs";
import { boundAdvisorInputTokens, openAIQuotaProvider } from "./advisor-transport.mjs";
import { advisorRoute, advisorSessionRoute } from "./management-advisor.js";
import { forecastingQuota } from "./production/quota-state.mjs";

const stages = Object.freeze({
  alpha: { origin: "https://d6owpirihdsus.cloudfront.net", api: "8qmgd1ghdi", table: "decisiontree-alpha-staging-Data-JH4B4OFXWER5",
    signing: "/forecasting-alpha/hmac-secret", modelKey: "/decisionnavigator-alpha/openai-api-key",
    cookie: "__Host-forecasting-alpha", ledger: "FORECASTING#ALPHA" },
  production: { origin: "https://www.engentlabs.com", api: "eoszayfkqd", table: "decisiontree-prod-data",
    signing: "/forecasting-prod/hmac-secret", modelKey: "/decisionnavigator-prod/openai-api-key",
    cookie: "__Host-forecasting-prod", ledger: "FORECASTING#PROD" }
});

function quotaStore({ table, partition, getItem, putItem }) {
  const key = { pk: { S: partition }, sk: { S: "STATE" } };
  return {
    async read(requested) {
      if (requested !== partition) throw Error("Unexpected Forecasting quota key.");
      const { Item } = await getItem({ TableName: table, Key: key, ConsistentRead: true });
      return Item && { revision: Number(Item.revision?.N), value: JSON.parse(Item.state.S) };
    },
    async replace(requested, revision, value) {
      if (requested !== partition) throw Error("Unexpected Forecasting quota key.");
      try {
        await putItem({ TableName: table, Item: { ...key, revision: { N: String(revision + 1) }, state: { S: JSON.stringify(value) } },
          ConditionExpression: "revision = :expected", ExpressionAttributeValues: { ":expected": { N: String(revision) } } });
        return true;
      } catch (error) {
        if (error.name === "ConditionalCheckFailedException") return false;
        throw error;
      }
    }
  };
}

export function forecastingQuotaRuntime({ environment, mode, expectedViewerIp, startsAt, endsAt, getItem, putItem,
  getParameter, fetcher, now = Date.now } = {}) {
  if (!Object.hasOwn(stages, environment)) throw Error("Invalid Forecasting stage.");
  const bindings = stages[environment];
  const { origin, api, table, signing, modelKey, cookie, ledger } = bindings;
  const unavailable = alphaAdvisorGateway(advisorRequestHandler(), { origin });
  if (!["verify", "live"].includes(mode)) return unavailable;
  const verification = mode === "verify";
  const restricted = mode !== "live";
  if (restricted && (!expectedViewerIp || !Number.isSafeInteger(startsAt) || !Number.isSafeInteger(endsAt) ||
      endsAt <= startsAt || endsAt - startsAt > 300_000)) return unavailable;
  const available = () => !restricted || (now() >= startsAt && now() < endsAt);
  const partition = ledger + "#QUOTA" + (verification ? "#VERIFY" : "");
  const quota = forecastingQuota(quotaStore({ table, partition, getItem, putItem }), partition);
  const admission = { admit: quota.admit, cancel: quota.release, complete: quota.release };
  let session;
  async function secureParameter(Name) {
    const { Parameter } = await getParameter({ Name, WithDecryption: true });
    if (Parameter?.Name !== Name || Parameter.Type !== "SecureString" ||
        typeof Parameter.Value !== "string") throw Error("Forecasting credential unavailable.");
    return Parameter.Value;
  }
  const provider = verification ? {
    async plan() { return { inputBound: 1 }; },
    async prepare() {
      return async () => ({ draft: "Forecasting quota verification fixture. No model request was made.",
        inputTokens: 0, outputTokens: 0 });
    }
  } : openAIQuotaProvider({ model: "gpt-6-luna", boundInputTokens: boundAdvisorInputTokens, fetcher,
    async readCredential() {
      const key = await secureParameter(modelKey);
      if (!/^sk-[A-Za-z0-9_-]{20,}$/.test(key)) throw Error("Unexpected Forecasting credential format.");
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
        if (!/^[a-f0-9]{64}$/i.test(secret)) throw Error("Unexpected Forecasting signing key format.");
        return forecastingGuestSession(Buffer.from(secret, "hex"), now, cookie);
      });
      const guestSession = await session;
      const handler = advisorRequestHandler({ enabled: true, providerBlocked: false, origin,
        guestSession, masterAllows, admission, provider, now, available });
      return await alphaAdvisorGateway(handler, { origin,
        trustedViewerIp: trusted => trusted.requestContext.http.sourceIp })(event);
    } catch {
      session = undefined;
      return unavailable(event);
    }
  };
}
