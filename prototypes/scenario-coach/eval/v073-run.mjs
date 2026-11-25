import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openEvaluationBudget } from '../../forecasting-coach/eval/local-provider.mjs';
import { boundAdvisorInputTokens } from '../../forecasting-coach/alpha-advisor-provider.mjs';
import { advisorEvidence, checkEvidenceClaims } from '../advisor-evidence.mjs';
import { directionEvidence } from '../advisor-direction-evidence.mjs';
import { advisorContradictions } from '../advisor-factual-checks.mjs';
import { timingContradictions } from '../advisor-v072.mjs';
import { buildMinimalContext } from '../advisor-v073.mjs';
import { advisorMessages } from '../advisor-prompt.mjs';
import { judgeMessages, parseJudge } from './v073-judge.mjs';
import { editorialSystem } from '../advisor-v069.mjs';

import { cases as warrantyCases } from './v068-holdout.mjs';
import { reservedCases } from './v066-holdout.mjs';
import { cases as holdouts } from './v073-holdout.mjs';
import { cases as previousHoldouts } from './v070-stage2-holdout.mjs';

const [phase, option, selection] = process.argv.slice(2);
const folder = new URL('../advisor-optimization.local/v073/', import.meta.url);
const path = (file) => new URL(file, folder);
const read = async (file) => JSON.parse(await readFile(path(file), 'utf8'));
const write = (file, data) => writeFile(path(file), JSON.stringify(data, null, 2), { flag:'wx' });
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const seal = hash(holdouts);
const versions = hash([editorialSystem,  await readFile(new URL('../advisor-v073.mjs',import.meta.url),'utf8')]);
const settings = { model:'gpt-6-luna', max_output_tokens:640, reasoning:{effort:'none'}, service_tier:'default', store:false };
const weights = [25,25,15,15,10,10];
const messages = (system, data) => [{role:'system',content:system},{role:'user',content:JSON.stringify(data)}];

function fixture(row) {
  if (row.selection) return { ...row, businessContext:row.context.businessContext ?? '', insights:row.workbookReview?.displayedInsights?.flat() };
  const { facts:base } = row;
  const facts = { ...base, exposure:advisorEvidence(base,'').calculated.referenceExposure ?? null };
  return { ...row, source:'synthetic prevalidated evidence', facts, selection:{
    sensitivity:facts.sensitivity?'ranked':'unavailable', alternative:facts.alternative?'user_selected':'none',
    nextUncertainty:row.nextUncertainty ?? null,
  }};
}

await mkdir(folder,{recursive:true});
if (phase==='freeze') {
  if (!['qualitative','enriched'].includes(option)||!['B','C'].includes(selection)) throw Error('Specify context and selected arm.');
  await read('development-'+option+'-compact.json');
  await write('frozen.json',{option,selection,seal,versions});
} else {
  if (!['development','holdout','repeat','bridge'].includes(phase)||process.env.SCENARIO_OPTIMIZATION_LIVE!=='1') throw Error('Explicit live authorization and phase required.');
  const frozen = ['holdout','repeat'].includes(phase) ? await read('frozen.json') : null;
  if (frozen && (frozen.seal!==seal || frozen.versions!==versions)) throw Error('Frozen input changed.');

  const captures=JSON.parse(await readFile(process.env.SCENARIO_STAGE2_CASES,'utf8')).map(fixture);
  const warranty=fixture(warrantyCases.find(({id})=>id==='warranty'));
  const fleet=fixture(reservedCases.find(({id})=>id==='fleet-renewal'));
  const courier=fixture(previousHoldouts.find(({id})=>id==='medical-courier'));
  const pump=fixture((await import('./v071-holdout.mjs')).cases.find(({id})=>id==='water-pump'));
  const timing= (await import('./v072-development.mjs')).timingCases;
  const byId=(id)=>captures.find((row)=>row.id===id);
  const cases=phase==='bridge' ? [byId('reference-capital'),...timing.slice(0,2).map(fixture)]
    : phase==='holdout' ? holdouts.map(fixture)
    : phase==='repeat' ? [byId('supplier'),warranty,byId('pumping-station'),fleet,courier,pump] : [byId('reference-capital'),byId('revised-capital'),byId('supplier'),byId('market-upside'),byId('microfilm'),byId('multiple'),...timing.slice(0,2).map(fixture)];
  const magnitudes=(frozen?.option ?? option)==='enriched';
  if (phase!=='magnitudes' && !['qualitative','enriched'].includes(frozen?.option??option)) throw Error('Choose a focused mode.');
  const run=randomUUID();
  let observed;
  const budget=await openEvaluationBudget(fileURLToPath(new URL('../../forecasting-coach/dist/coach-ai-eval-v073-'+phase+'-'+run+'/',import.meta.url)),{
    key:process.env.OPENAI_API_KEY,maxCalls:cases.length*7,maxMicros:1_000_000,async transport(url,options){
      const request=JSON.parse(options.body);
      for(const [key,value] of Object.entries(settings)) if(JSON.stringify(request[key])!==JSON.stringify(value)) throw Error('Provider configuration mismatch.');
      const response=await fetch(url,options);
      const data=await response.clone().json().catch(()=>null);
      observed={http:response.status,model:data?.model,state:data?.status,code:data?.error?.code};
      return response;
    },
  });
  async function call(input) {
    if(boundAdvisorInputTokens({input})>4096)return {unavailable:'input envelope'};
    const before=budget.snapshot(), start=performance.now();
    observed=null;
    let draft, unavailable;
    try { draft=await budget.complete(input,640); }
    catch(error) {
      if(observed?.state==='incomplete')unavailable='incomplete output';
      else if((error.name==='TimeoutError'||observed?.http===400)&&budget.snapshot().reservedMicros){
        await budget.carryReservation(); unavailable=error.name==='TimeoutError'?'timeout':'provider rejection';
      } else throw error;
    }
    const after=budget.snapshot();
    if(draft&&observed.model!==settings.model) throw Error('Unexpected model.');
    return {draft,unavailable,...observed,ms:Math.round(performance.now()-start),
      input:after.inputTokens-before.inputTokens,output:after.outputTokens-before.outputTokens,cost:after.spentMicros-before.spentMicros};
  }
  async function compare(row, left, right) {
    if (!left.draft || !right.draft) return { reason: 'missing generation', attempts: [] };
    const flip = parseInt(hash([phase,row.id,left.arm,right.arm]).slice(0,2),16)%2;
    const input = { context: row.businessContext,
      decision: [row.detailed.calculated.objective, row.detailed.calculated.originalDecision],
      insights: row.insights.text, a: flip ? right.draft : left.draft, b: flip ? left.draft : right.draft };
    const attempts = [];
    for (const compact of [false, true]) {
      const review = judgeMessages(input, compact);
      const response = review ? await call(review) : { unavailable: 'input envelope' };
      const parsed = parseJudge(response.draft);
      const reason = parsed ? undefined : response.unavailable ?? 'invalid scoring format';
      attempts.push({ compact, reason, response });
      if (parsed) return { attempts, scores: flip ? parsed.scores.toReversed() : parsed.scores,
        winner: parsed.winner === 'tie' ? 'tie' : (parsed.winner === 'A') === Boolean(flip) ? 'right' : 'left',
        why: parsed.why };
    }
    return { attempts, reason: attempts.at(-1).reason };
  }
  try {
    const rows=[];
    for(const item of cases) {
      const {id,source,facts,businessContext,insights,selection}=item;
      const detailed=directionEvidence(facts,businessContext);
      const focused=buildMinimalContext({facts,selection},{currentFacts:facts,businessContext}).generationContext;
      const baseline=advisorMessages(facts,businessContext)[0].content;
      const specs=[['A',baseline,advisorEvidence(facts,businessContext)],['B',editorialSystem,detailed],['C',editorialSystem,focused]];
      const row={id,source,businessContext,detailed,focused,insights:{source:insights?'captured Coach':'synthetic equivalent',
        text:insights??facts.outcomes.map(({scenario,original,alternative})=>[scenario,original,alternative].join(': '))},responses:[],judgments:[]};
      for(const [arm,system,context] of specs) {
        const result=await call(messages(system,context));
        row.responses.push({arm,context,...result, ...(result.draft&&{audit:{
          contradictions:[...advisorContradictions(facts,result.draft,businessContext),...timingContradictions(facts,result.draft)],
          claims:checkEvidenceClaims(advisorEvidence(facts,''),result.draft),words:result.draft.trim().split(/\s+/).length,
        }})});
      }
      for(const [a,b] of [[0,1],[1,2]]) row.judgments.push(await compare(row,row.responses[a],row.responses[b]));
      rows.push(row);
      await write(run+'-'+id+'.json',row);
      console.log(phase,id);
    }
    await write((phase==='development'?phase+'-'+option+'-compact':phase)+'.json',{phase,run,settings,weights,magnitudes,rows,receipt:budget.snapshot()});
    console.log(JSON.stringify(budget.snapshot()));
  } finally {await budget.close();}
}
