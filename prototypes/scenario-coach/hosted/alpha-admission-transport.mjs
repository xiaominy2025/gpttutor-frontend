import { createHash, createHmac } from 'node:crypto';
import { SignatureV4 } from '@smithy/signature-v4';

const alphaEndpoint = new URL('https://8qmgd1ghdi.execute-api.us-east-1.amazonaws.com/internal/coaches/scenario/ai');
const operations = new Set(['verify', 'admit', 'dispatch', 'settle', 'master', 'acquire', 'finish']);

class Sha256 {
  constructor(secret) { this.hash = secret ? createHmac('sha256', secret) : createHash('sha256'); }
  update(bytes) { this.hash.update(bytes); }
  async digest() { return this.hash.digest(); }
}

function lambdaCredentials() {
  const { AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey,
    AWS_SESSION_TOKEN: sessionToken } = process.env;
  if (!accessKeyId || !secretAccessKey || !sessionToken) throw new Error('Alpha runtime credentials unavailable.');
  return { accessKeyId, secretAccessKey, sessionToken };
}

export function createAdmissionTransport({ credentials = lambdaCredentials, fetcher = fetch, endpoint, allowedOperations }) {
  const signer = new SignatureV4({ service: 'execute-api', region: 'us-east-1', credentials, sha256: Sha256 });
  return async (operation, fields = {}) => {
    if (!allowedOperations.has(operation)) throw new Error('Invalid admission operation.');
    const signed = await signer.sign({
      method: 'POST', protocol: endpoint.protocol, hostname: endpoint.hostname, path: endpoint.pathname,
      headers: { host: endpoint.host, 'content-type': 'application/json' },
      body: JSON.stringify({ ...fields, operation }),
    });
    const result = await fetcher(endpoint, {
      method: signed.method, headers: signed.headers, body: signed.body,
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(2500),
    });
    return { status: result.status, body: await result.json() };
  };
}

export function alphaAdmissionTransport({ endpoint = alphaEndpoint, ...options } = {}) {
  return createAdmissionTransport({ ...options, endpoint, allowedOperations: operations });
}
