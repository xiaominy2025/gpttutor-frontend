import { isIP } from 'node:net';
import { hostedScenarioAdvisor, scenarioAdvisorRoute } from './advisor-handler.mjs';

const expectedRoute = 'POST ' + scenarioAdvisorRoute;

export function alphaScenarioLambda({ origin, apiId = '8qmgd1ghdi', createAdmission, provider }) {
  return async event => {
    const send = (statusCode, error) => ({
      statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify({ error }),
    });
    if (event.version !== '2.0' || event.requestContext?.apiId !== apiId ||
        event.requestContext.stage !== '$default' || event.routeKey !== expectedRoute ||
        event.rawPath !== scenarioAdvisorRoute || event.requestContext?.http?.method !== 'POST') {
      return send(404, 'Route unavailable.');
    }
    const sourceIp = event.requestContext.http.sourceIp;
    if (typeof sourceIp !== 'string' || !isIP(sourceIp)) return send(503, 'AI advice is temporarily unavailable.');
    const body = event.body ?? '';
    if (typeof body !== 'string' || body.length > (event.isBase64Encoded ? 9600 : 7200)) {
      return send(413, 'Analytical summary exceeds the input limit.');
    }
    try {
      const headers = new Headers(event.headers);
      if (Array.isArray(event.cookies)) headers.set('cookie', event.cookies.join('; '));
      const request = new Request(origin + scenarioAdvisorRoute, {
        method: 'POST', headers, body: event.isBase64Encoded ? Buffer.from(body, 'base64') : body,
      });
      const handle = hostedScenarioAdvisor({ origin, admission: createAdmission(), provider });
      const response = await handle(request, sourceIp);
      return {
        statusCode: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      };
    } catch {
      return send(503, 'AI advice is temporarily unavailable.');
    }
  };
}
