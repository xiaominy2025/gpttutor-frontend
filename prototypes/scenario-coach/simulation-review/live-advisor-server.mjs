import { randomBytes } from 'node:crypto';
import { boundAdvisorInputTokens, openAIAdvisorProvider } from '../../forecasting-coach/alpha-advisor-provider.mjs';
import { advisorRoute, liveMessages, renderLiveNarrative, validLiveRequest } from './live-advisor.js';
import { outputLimit } from '../advisor-baseline.mjs';

const localAddresses=new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);
const allowedPath='/simulation-review.html';
const cookie='simulation_local_advisor';
const bodyLimit=12000;

async function readBody(request) {
  if (Number(request.headers['content-length'])>bodyLimit) throw Error('Oversized request');
  const chunks=[];
  let bytes=0;
  for await (const chunk of request) {
    bytes+=chunk.length;
    if (bytes>bodyLimit) throw Error('Oversized request');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const responseFields=['answer','tradeoff','action'];

export async function planSimulationAdvice(provider,messages) {
  const plan=await provider.plan(messages,outputLimit);
  plan.body.text={format:{type:'json_schema',name:'simulation_management_advice',strict:true,schema:{
    type:'object',additionalProperties:false,required:responseFields,
    properties:Object.fromEntries(responseFields.map(field=>[field,{type:'string'}])),
  }}};
  return plan;
}

function readDraft(draft) {
  const value=JSON.parse(draft);
  if (!value||Object.keys(value).length!==responseFields.length||
    !responseFields.every(field=>typeof value[field]==='string'&&value[field].trim()&&!/[\r\n]/.test(value[field]))) return null;
  return responseFields.map(field=>value[field].trim()).join('\n\n');
}

export function simulationAdvisorPlugin({
  enabled=process.env.SIMULATION_LOCAL_AI==='1',
  credential=()=>process.env.OPENAI_API_KEY,
  variant='baseline',
  maxCalls=12, fetcher=fetch, receipt=enabled ? entry=>console.info('Simulation Advisor',JSON.stringify(entry)) : ()=>{},
}={}) {
  const session=randomBytes(32).toString('hex');
  const available=()=>enabled && Boolean(credential()?.trim());
  const provider=openAIAdvisorProvider({model:'gpt-6-luna',inputRate:125000,outputRate:500000,
    boundInputTokens:boundAdvisorInputTokens,readCredential:credential,fetcher});
  const used=new Set();
  let inFlight=false;
  return {
    name:'simulation-local-advisor',
    configureServer(server) {
      server.middlewares.use(async (request,response,next)=>{
        const host=request.headers.host;
        const local=/^127\.0\.0\.1:\d+$/.test(host??'') && localAddresses.has(request.socket.remoteAddress);
        const site=request.headers['sec-fetch-site'];
        const path=request.url?.split('?')[0];
        const send=(status,payload)=>{
          response.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
          response.end(JSON.stringify(payload));
        };
        if (path!==advisorRoute) {
          if (local && path===allowedPath && request.method==='GET' && site!=='cross-site' && request.headers.accept?.includes('text/html')) {
            response.setHeader('Set-Cookie',cookie+'='+session+'; HttpOnly; SameSite=Strict; Path='+advisorRoute);
          }
          return next();
        }
        if (!local || site==='cross-site' || !request.headers.cookie?.split('; ').includes(cookie+'='+session)) {
          return send(403,{error:'Reload the local Simulation Coach before requesting advice.'});
        }
        if (request.method==='GET') return send(200,{available:available()});
        if (request.headers.origin!=='http://'+host) return send(403,{error:'Use the local Simulation Coach to request advice.'});
        if (request.method!=='POST'||!/^application\/json(?:;|$)/i.test(request.headers['content-type']??'')) {
          return send(415,{error:'Send a JSON request from the local Coach.'});
        }
        if (!available()) return send(503,{error:'Live AI is unavailable in this local session.'});
        let value;
        try {value=await readBody(request);} catch {return send(400,{error:'The analytical context could not be read.'});}
        if (!validLiveRequest(value)) return send(400,{error:'Review the simulation and shorten the business context before trying again.'});
        const messages=liveMessages(value);
        if (boundAdvisorInputTokens({input:messages})>8192) return send(413,{error:'This request contains too much analytical context.'});
        if (inFlight || used.has(value.requestId) || used.size>=maxCalls) return send(429,{error:'The local evaluation is busy or has reached its request limit.'});
        inFlight=true;
        used.add(value.requestId);
        const time=performance.now();
        let usage={};
        let status=503;
        try {
          const plan=await planSimulationAdvice(provider,messages);
          const dispatch=await provider.prepare(plan);
          const result=await dispatch();
          usage={inputTokens:result.inputTokens,outputTokens:result.outputTokens,estimatedMicroUsd:result.cost};
          let narrative;
          try { narrative=readDraft(result.draft); } catch { /* A malformed response is withheld. */ }
          if (!narrative||!renderLiveNarrative(narrative,value.evidence)) {
            status=502;
            return send(status,{error:'The advice could not be verified against the simulation. Discover Insights remains available.'});
          }
          status=200;
          return send(status,{version:2,requestId:value.requestId,narrative});
        } catch {
          return send(status,{error:'The local AI provider could not complete the request.'});
        } finally {
          inFlight=false;
          receipt({variant,attempt:used.size,status,ms:Math.round(performance.now()-time),...usage});
        }
      });
    },
  };
}
