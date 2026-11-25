import { alphaAdmissionTransport } from './alpha-admission-transport.mjs';

export function quotaAdmissionClient({ environment, send = alphaAdmissionTransport() }) {
  if (!['alpha', 'prod'].includes(environment)) throw Error('Unknown Scenario environment.');
  const call = (operation, fields = {}) => send(operation, { ...fields, contractVersion: 2 });
  const accepted = (response, field) => response.status === 200 && response.body?.[field] === true;

  return {
    completionAcknowledgmentRequired: false,
    async master() { return accepted(await call('master'), 'enabled'); },
    async verify({ origin, cookie, sourceIp }) {
      const response = await call('verify', { origin, cookie, sourceIp });
      if ([400, 401, 403].includes(response.status)) return false;
      if (!accepted(response, 'verified')) throw Error('Scenario Guest proof unavailable.');
      return true;
    },
    async admit({ origin, cookie, sourceIp, requestId, model, requestBytes, maxOutputTokens }) {
      const response = await call('acquire', { origin, cookie, sourceIp, requestId, model, requestBytes, maxOutputTokens });
      if (response.status === 429) return null;
      if (accepted(response, 'admitted') && response.body.leaseId === requestId &&
          response.body.environment === environment && response.body.coach === 'scenario' &&
          response.body.noRetry === true) return response.body.leaseId;
      throw Error('Scenario quota admission unavailable.');
    },
    async dispatch({ leaseId }) {
      const response = await call('dispatch', { leaseId });
      if (!accepted(response, 'allowed') || response.body.noRetry !== true) throw Error('Scenario quota dispatch unconfirmed.');
      return true;
    },
    // v1 and v2 share the handler lifecycle; v2 sends only the operational disposition.
    async settle({ leaseId, uncertain, notDispatched, usage }) {
      const outcome = uncertain === true ? 'uncertain' : notDispatched === true ? 'not_dispatched'
        : usage ? 'completed' : null;
      if (!outcome) return false;
      return accepted(await call('finish', { leaseId, outcome }), 'finished');
    },
  };
}
