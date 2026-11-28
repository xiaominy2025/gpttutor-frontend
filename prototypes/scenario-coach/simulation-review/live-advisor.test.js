import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { advisorRoute, liveEvidence, liveMessages, renderLiveNarrative, validLiveRequest, verifiedLiveResponse } from './live-advisor.js';
import { simulationAdvisorPlugin } from './live-advisor-server.mjs';

const evidence=liveEvidence({
  evidence:{output:'Profit',direction:'max',decision:'Machines',selected:0,coverage:80,target:5,
    alternatives:[{value:3,mean:5,low:-4,high:10}]},
  targetCustom:false,targetLikelihood:.6,outputFormat:'$',
  assumptions:[{label:'Demand',key:'demand',format:'0%',distribution:{kind:'uniform',parameters:{minimum:0,maximum:.2}}}],
  economicModel:{reference:8,curves:[{variable:{key:'demand'},p10:.02,p90:.18,lowInput:2,highInput:10,spread:8}]},
  comparisonSelection:{selected:4,coverage:90,rows:[{value:3,mean:5,low:-6,high:12},{value:4,mean:7,low:-9,high:16}]},
});
const request={version:2,requestId:'scenario-test-1',evidence,context:'Risk averse'};
const narrative=[
  'If limiting downside matters most, start with {{original}} machines. Compare that plan with the larger evaluated commitment and agree on the downside the organization can absorb.',
  'The larger commitment offers higher expected profit, but its lower range boundary also declines. Demand merits attention because sales volumes can materially affect profit across the tested endpoints.',
  'Confirm orders with sales before raising capacity. Revisit the choice once signed orders consistently support the higher commitment, and verify that a staged purchase is feasible with suppliers.',
].join('\n\n');

test('builds bounded current evidence and keeps business context out of system instructions',()=>{
  assert.equal(validLiveRequest(request),true);
  assert.equal(evidence.target.kind,'expected');
  assert.equal(evidence.target.below,.4);
  assert.equal(evidence.sensitivity.reference,8);
  assert.equal(evidence.comparison.coverage,90);
  assert.equal(validLiveRequest({...request,evidence:{...evidence,target:{...evidence.target,below:.7}}}),false);
  assert.equal(validLiveRequest({...request,evidence:{...evidence,rawSamples:[1]}}),false);
  assert.doesNotMatch(liveMessages(request)[0].content,/Risk averse/);
  assert.match(liveMessages(request)[1].content,/Risk averse/);
  const generation=JSON.parse(liveMessages(request)[1].content);
  assert.deepEqual(Object.keys(generation).slice(0,3),['objective','discoverInsights','userProvidedBusinessContext']);
  assert.match(generation.discoverInsights.performance,/central \{\{baselineCoverage\}\}/);
  assert.match(generation.discoverInsights.criticalUncertainties,/Demand.*largest economic spread/);
  assert.match(generation.discoverInsights.decisionComparison,/selected alternative’s mean is higher/);
  assert.equal(generation.supportingEvidence.decision.evaluated.length,2);
  assert.ok(!JSON.stringify(generation).includes('parameters')&&!JSON.stringify(generation).includes('rawSamples'));
  const staged=JSON.parse(liveMessages({...request,context:'Can we stage the investment?'})[1].content);
  assert.deepEqual(staged.allowedReferences,['originalVsSelected']);
  assert.deepEqual(staged.discoverInsights,generation.discoverInsights);
  assert.equal(staged.supportingEvidence,undefined);
  const b=JSON.parse(liveMessages({...request,context:'Risk taking'})[1].content);
  assert.deepEqual(b.discoverInsights,generation.discoverInsights);
  assert.deepEqual(b.supportingEvidence,generation.supportingEvidence);
});

test('validates active request and replaces only verified economic and decision references',()=>{
  assert.match(renderLiveNarrative(narrative,evidence),/3 machines/);
  assert.equal(renderLiveNarrative(narrative.replace('{{original}}','{{decision5}}'),evidence),null);
  assert.equal(renderLiveNarrative(narrative.replace('{{original}}','27'),evidence),null);
  assert.equal(renderLiveNarrative(narrative.replace('{{original}}','five'),evidence),null);
  assert.equal(verifiedLiveResponse({version:2,requestId:'stale-request',narrative},request),null);
});

test('accepts repeated valid references and keeps unsupported numbers and sensitivity claims out',()=>{
  assert.equal(renderLiveNarrative(narrative.replace('Compare that plan','The alternative raises profit from {{mean1}} to {{mean0}}. Compare that plan'),evidence),null);
  assert.equal(renderLiveNarrative(narrative.replace('Compare that plan','The alternative raises profit by {{mean1}}. Compare that plan'),evidence),null);
  assert.equal(renderLiveNarrative(narrative.replace('Compare that plan','Compare.\nCompare that plan'),evidence),null);
  assert.equal(renderLiveNarrative(narrative.replace('Compare that plan','The mean is {{mean0}} versus {{mean1}}, implying higher average return for the smaller commitment. Compare that plan'),evidence),null);
  assert.equal(renderLiveNarrative(narrative.replace('Compare that plan','Its lower outcome is {{lower1}} versus {{lower0}}, making it the more conservative choice. Compare that plan'),evidence),null);
  assert.ok(renderLiveNarrative(narrative.replace('Compare that plan','These are scenarios, not guarantees. Compare that plan'),evidence));
  assert.deepEqual(JSON.parse(liveMessages(request)[1].content).supportingEvidence.decision.bestDownsideFirst,[0,1]);
  assert.equal(renderLiveNarrative('What should I prioritize?\n'+narrative,evidence),renderLiveNarrative(narrative,evidence));
  assert.ok(renderLiveNarrative(narrative.replace('Compare that plan','Use this as evidence, not as a guarantee. Compare that plan'),evidence));
  assert.equal(renderLiveNarrative(narrative.replace('Compare that plan','It has the highest upper outcome, {{upper0}}. Compare that plan'),evidence),null);
  assert.ok(renderLiveNarrative(narrative.replace('Demand merits attention','The screen does not establish the probability of those endpoints or guarantee the same effect in operations. Demand merits attention'),evidence));
  assert.equal(renderLiveNarrative(narrative.replace('Compare that plan','It has a higher mean outcome, {{mean0}} versus {{mean1}}. Compare that plan'),evidence),null);
  assert.equal(renderLiveNarrative(narrative.replace('Compare that plan','Its {{endpointLowInput0}} maps to {{lower0}}. Compare that plan'),evidence),null);
  assert.equal(renderLiveNarrative(narrative.replace('Compare that plan','Its lower outcome is {{lower0}} versus {{lower1}} for {{decision0}}. Compare that plan'),evidence),null);
  assert.equal(renderLiveNarrative(narrative.replace('Compare that plan','{{decision0}} machines has the highest expected profit. Compare that plan'),evidence),null);
  assert.match(renderLiveNarrative(narrative.replace('{{original}} machines','{{expectedLeader}} machines'),evidence),/4 machines/);
  const repeated=narrative.replace('{{original}}',Array(9).fill('{{original}}').join(' '));
  assert.ok(renderLiveNarrative(repeated,evidence));
  assert.equal(renderLiveNarrative(narrative.replace('{{original}} machines','a five-machine purchase'),evidence),null);
  assert.equal(renderLiveNarrative(narrative.replace('Demand merits attention','The simulated impact was {{spread0}}. Demand merits attention'),evidence),null);
  assert.ok(renderLiveNarrative(narrative.replace('Demand merits attention','The workbook endpoints were {{endpointLowInput0}} and {{endpointHighInput0}}. Demand merits attention'),evidence));
  assert.ok(renderLiveNarrative(narrative.replace('agree on the downside','remember the range is not a guarantee and agree on the downside'),evidence));
  assert.equal(renderLiveNarrative(narrative.replace('agree on the downside','the plan guarantees a profit and requires agreement on the downside'),evidence),null);
});

test('renders grounded target and decision comparisons as complete statements',()=>{
  const facts=JSON.parse(liveMessages(request)[1].content);
  assert.equal(facts.supportingEvidence.decision.originalRow,0);
  assert.equal(facts.supportingEvidence.decision.selectedRow,1);
  const withComparison=narrative.replace('{{original}} machines','the existing commitment').replace('The larger commitment offers higher expected profit, but its lower range boundary also declines.','{{originalVsSelected}}');
  assert.match(renderLiveNarrative(withComparison,evidence),/original decision \(3\).*selected alternative \(4\)/);
  assert.equal(renderLiveNarrative(withComparison,{...evidence,comparison:{...evidence.comparison,selected:3}}),null);
  assert.equal(renderLiveNarrative(withComparison.replace('Demand merits attention','The machine count is {{decision1}}. Demand merits attention'),evidence),null);
  assert.ok(renderLiveNarrative(withComparison.replace('Demand merits attention','The comparison does not quantify that timing trade-off or guarantee a safer staged outcome. Demand merits attention'),evidence));
  assert.ok(renderLiveNarrative(withComparison.replace('Demand merits attention','The workbook spread is {{spread0}}, not a forecast of simulated outcomes. Demand merits attention'),evidence));
  assert.equal(renderLiveNarrative(withComparison.replace('Demand merits attention','Staging is feasible as a management approach. Demand merits attention'),evidence),null);
  assert.ok(renderLiveNarrative(withComparison.replace('Demand merits attention','If staging is feasible, confirm lead times. Demand merits attention'),evidence));
  const withTarget=narrative.replace('The larger commitment offers higher expected profit, but its lower range boundary also declines.','{{originalTargetSummary}}');
  assert.match(renderLiveNarrative(withTarget,evidence),/60% of simulated outcomes reach or exceed the expected outcome of \$5/);
});

test('local middleware checks session, origin, request shape and replay before provider dispatch',async t=>{
  let calls=0;
  let middleware;
  simulationAdvisorPlugin({enabled:true,credential:()=>'fixture',receipt:()=>{},fetcher:async (_url,options)=>{
    calls++;
    assert.equal(JSON.parse(options.body).model,'gpt-6-luna');
    return Response.json({status:'completed',usage:{input_tokens:100,output_tokens:99},output:[
      {type:'message',role:'assistant',content:[{type:'output_text',text:calls===1?JSON.stringify(Object.fromEntries(narrative.split('\n\n').map((paragraph,i)=>[['answer','tradeoff','action'][i],paragraph]))):'{"answer":"Draft"} }\n{"answer":"Another draft"}'}]},
    ]});
  }}).configureServer({middlewares:{use:handler=>{middleware=handler;}}});
  const server=createServer((req,res)=>middleware(req,res,()=>res.end('app')));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const page=await fetch(origin+'/simulation-review.html',{headers:{Accept:'text/html'}});
  const cookie=page.headers.get('set-cookie').split(';')[0];
  const send=(body,headers={})=>fetch(origin+advisorRoute,{method:'POST',headers:{cookie,origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  assert.equal((await send(request,{cookie:''})).status,403);
  assert.equal((await send(request,{origin:'http://wrong.example'})).status,403);
  assert.equal((await send({...request,evidence:{}})).status,400);
  assert.equal(calls,0);
  const response=await send(request);
  assert.equal(response.status,200);
  assert.match(verifiedLiveResponse(await response.json(),request),/3 machines/);
  assert.equal((await send(request)).status,429);
  assert.equal(calls,1);
  const malformed=await send({...request,requestId:'scenario-test-2'});
  assert.equal(malformed.status,502);
  assert.equal((await malformed.json()).narrative,undefined);
  assert.equal(calls,2);
});

test('hosted Simulation validates ingress and requires its own admission before invoking the provider', async () => {
  const { createHostedAdvisor, hostedAdvisorRoute } = await import('./hosted-advisor.mjs');
  const origin = 'https://alpha.example';
  const event = {version:'2.0', routeKey:'POST '+hostedAdvisorRoute, rawPath:hostedAdvisorRoute,
    requestContext:{apiId:'alpha-test',stage:'$default',http:{method:'POST',sourceIp:'192.0.2.1'}},
    headers:{origin,'content-type':'application/json','x-forwarded-for':'192.0.2.2'}, cookies:['guest=fixture'],
    body:JSON.stringify(request)};
  const operations = [];
  let calls = 0, enabled = true, coach = 'simulation', acquireStatus = 200, allowed = true;
  let draft = JSON.stringify(Object.fromEntries(narrative.split('\n\n').map((value,i)=>[['answer','tradeoff','action'][i],value])));
  const handler = createHostedAdvisor({apiId:'alpha-test',origin,enabled:()=>enabled,
    admissionTransport:async (operation, fields)=>{
      assert.equal(fields.contractVersion,2);
      operations.push(operation);
      if(operation==='acquire'){
        assert.equal(fields.sourceIp,'192.0.2.1');
        assert.equal(fields.cookie,'guest=fixture');
        return {status:acquireStatus,body:{admitted:true,leaseId:request.requestId,environment:'alpha',coach,noRetry:true}};
      }
      return {status:200,body:{allowed,noRetry:true,finished:true}};
    },
    provider:{plan:async()=>({inputBound:100,body:{model:'gpt-6-luna',max_output_tokens:640}}),
      prepare:async plan=>async ()=>{assert.equal(plan.body.text.format.strict,true);calls++;return {draft};}}});
  assert.equal((await handler({...event,rawPath:hostedAdvisorRoute+'/'})).statusCode,404);
  assert.equal((await handler({...event,headers:{...event.headers,origin:'https://other.example'}})).statusCode,403);
  assert.equal((await handler({...event,requestContext:{...event.requestContext,http:{method:'POST'}}})).statusCode,503);
  enabled=false;
  assert.equal((await handler(event)).statusCode,503);
  assert.deepEqual(operations,[]);
  enabled=true;
  acquireStatus=401;
  assert.equal((await handler(event)).statusCode,401);
  acquireStatus=429;
  assert.equal((await handler(event)).statusCode,429);
  acquireStatus=200;
  coach='scenario';
  assert.equal((await handler(event)).statusCode,503);
  coach='simulation';
  allowed=false;
  assert.equal((await handler(event)).statusCode,503);
  assert.equal(calls,0);
  allowed=true;
  operations.length=0;
  const response=await handler(event);
  assert.equal(response.statusCode,200);
  assert.ok(verifiedLiveResponse(JSON.parse(response.body),request));
  assert.deepEqual(operations,['acquire','dispatch','finish']);
  draft='{"answer":"A false result of $9000."}';
  assert.equal((await handler(event)).statusCode,502);
  assert.equal(calls,2);
});
