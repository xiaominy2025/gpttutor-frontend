import { hostedScenarioAdvisor, scenarioAdvisorRoute } from './advisor-handler.mjs';
import { scenarioGateway } from './scenario-gateway.mjs';

export function alphaScenarioLambda({ origin, apiId = '8qmgd1ghdi', createAdmission, provider }) {
  return scenarioGateway({
    origin, apiId, route: scenarioAdvisorRoute,
    createHandler: () => hostedScenarioAdvisor({ origin, admission: createAdmission(), provider }),
  });
}
