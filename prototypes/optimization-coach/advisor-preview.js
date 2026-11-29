import { randomBytes } from 'node:crypto';
import { advisorError } from './advisor-facts.js';
import { advisorInput, advisorOutput, validateAdvice } from './advisor-narrative.js';
export { validateAdvice } from './advisor-narrative.js';

const route = '/api/optimization/management-perspective';
const cookie = 'optimization_local_advisor';
export function advisorPreview() {
  const session = randomBytes(32).toString('hex');
  let pending = false;
  let last = 0;
  function middleware(server) {
    server.middlewares.use(async (request,response,next) => {
      const host = request.headers.host ?? '';
      const local = /^(127\.0\.0\.1|localhost):\d+$/.test(host) &&
        ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(request.socket.remoteAddress);
      if (request.url !== route) {
        if (local && request.method === 'GET' && request.url === '/' && request.headers.accept?.includes('text/html') &&
            request.headers['sec-fetch-site'] !== 'cross-site') {
          response.setHeader('Set-Cookie', cookie+'='+session+'; HttpOnly; SameSite=Strict; Path='+route);
        }
        return next();
      }
      const send = (status,payload) => {
        response.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
        response.end(JSON.stringify(payload));
      };
      if (!local || request.headers.origin !== 'http://'+host || request.headers['sec-fetch-site'] === 'cross-site' ||
          !request.headers.cookie?.split('; ').includes(cookie+'='+session)) return send(403,{error:'Reload the local Optimization Coach before requesting advice.'});
      if (request.method !== 'POST' || !/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) return send(415,{error:'Send JSON from the local Coach.'});
      const key = process.env.OPENAI_API_KEY;
      if (!key) return send(503,{category:'configuration',error:'Live AI is not configured in this local preview.'});
      let value;
      try {
        let size = 0;
        const body = [];
        for await (const chunk of request) {
          size += chunk.length;
          if (size > 16000) return send(413,{error:'The advisor context exceeds the local request limit.'});
          body.push(chunk);
        }
        value = JSON.parse(Buffer.concat(body).toString('utf8'));
        const text = (item,length) => typeof item === 'string' && item.trim() && item.length <= length;
        if ((value?.managementObjective !== undefined && (typeof value.managementObjective !== 'string' || value.managementObjective.length > 600)) ||
            !text(value?.objective,350) || !value.evidence || typeof value.evidence.originalFeasible !== 'boolean' ||
            !Number.isFinite(value.evidence.originalCalculatedObjective) || !Number.isFinite(value.evidence.optimalObjective) || !['maximize','minimize'].includes(value.direction) ||
            value.insights?.length !== 3 || !value.insights.every(item => text(item,1500)) ||
            !Array.isArray(value.decisions) || value.decisions.length > 12 || value.decisions.some(item =>
              !text(item?.label,350) || !Number.isFinite(item.original) || !Number.isFinite(item.optimized))) throw Error();
      } catch { return send(400,{error:'The analytical context is invalid.'}); }
      if (pending || Date.now()-last < 1000) return send(429,{error:'An Advisor request is already in progress or just completed.'});
      pending = true; last = Date.now();
      try {
        const model = process.env.OPTIMIZATION_ADVISOR_MODEL || 'gpt-6-luna';
        const upstream = await fetch('https://api.openai.com/v1/responses', {
          method:'POST', redirect:'error', signal:AbortSignal.timeout(25000),
          headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
          body:JSON.stringify({model,max_output_tokens:1100,store:false,
            input:advisorInput(value)}),
        });
        if (!upstream.ok) {
          const configuration=[401,403,404].includes(upstream.status);
          return send(502,{category:configuration ? 'configuration' : 'provider',
            error:configuration ? 'The provider could not use the local AI configuration.' : 'The AI provider could not complete the request.'});
        }
        const text=await upstream.json().then(advisorOutput).catch(()=>{throw advisorError('format','provider_output');});
        return send(200,{sections:validateAdvice(text,value)});
      } catch (error) {
        if (error.category) {
          console.info('[Optimization Advisor]',{category:error.category,rule:error.rule});
          return send(502,{category:error.category,error:error.category==='facts' ?
            'The AI draft did not pass the factual review.' : 'The AI provider returned a response the Coach could not read.'});
        }
        return send(502,{category:'provider',error:'The live AI request could not be confirmed.'});
      } finally { pending = false; }
    });
  }
  return {name:'optimization-local-advisor', configureServer:middleware, configurePreviewServer:middleware};
}
