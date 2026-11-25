import { alphaAdmissionTransport } from './alpha-admission-transport.mjs';

export function alphaAdmissionClient(send = alphaAdmissionTransport()) {
  const accepted = (response, field) => response.status === 200 && response.body?.[field] === true;

  return {
    async master() { return accepted(await send('master'), 'enabled'); },
    async verify(proof) {
      const response = await send('verify', proof);
      if ([400, 401, 403].includes(response.status)) return false;
      if (!accepted(response, 'verified')) throw Error('Alpha Guest verification unavailable.');
      return true;
    },
    async admit(request) {
      const response = await send('admit', request);
      if (response.status === 429) return null;
      if (response.status === 200 && response.body?.leaseId === request.requestId &&
          response.body.reservationMicros === 832) return response.body.leaseId;
      throw Error('Alpha admission unavailable.');
    },
    async dispatch(lease) {
      const response = await send('dispatch', lease);
      if (response.status !== 200) throw Error('Alpha dispatch was not authorized.');
      if (!accepted(response, 'allowed')) throw Error('Alpha dispatch result is ambiguous.');
      return true;
    },
    async settle(outcome) {
      const response = await send('settle', outcome);
      return response.status === 200 && (outcome.uncertain
        ? response.body?.requiresReconciliation === true
        : Number.isSafeInteger(response.body?.costMicros) && response.body.costMicros >= 0);
    },
  };
}
