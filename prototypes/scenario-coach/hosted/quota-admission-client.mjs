export const quotaOperations = new Set(['acquire', 'dispatch', 'finish']);

export function quotaAdmissionClient({ environment, send }) {
  if (!['alpha', 'prod'].includes(environment)) throw Error('Unknown Scenario environment.');
  const call = (operation, fields) => send(operation, { ...fields, contractVersion: 2 });
  const accepted = (response, field) => response.status === 200 && response.body?.[field] === true;

  return {
    async acquire({ origin, cookie, sourceIp, requestId, model, requestBytes, maxOutputTokens }) {
      const response = await call('acquire', { origin, cookie, sourceIp, requestId, model, requestBytes, maxOutputTokens });
      if (response.status === 429) return { denied: 429 };
      if ([401, 403].includes(response.status)) return { denied: 401 };
      if (accepted(response, 'admitted') && response.body.leaseId === requestId &&
          response.body.environment === environment && response.body.coach === 'scenario' &&
          response.body.noRetry === true) return { leaseId: response.body.leaseId };
      throw Error('Scenario quota admission unavailable.');
    },
    async dispatch({ leaseId }) {
      const response = await call('dispatch', { leaseId });
      if (!accepted(response, 'allowed') || response.body.noRetry !== true) throw Error('Scenario quota dispatch unconfirmed.');
      return true;
    },
    async finish({ leaseId, outcome }) {
      return accepted(await call('finish', { leaseId, outcome }), 'finished');
    },
  };
}
