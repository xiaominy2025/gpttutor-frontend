import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { openEvaluationBudget } from '../../forecasting-coach/eval/local-provider.mjs';
import { boundAdvisorInputTokens } from '../../forecasting-coach/alpha-advisor-provider.mjs';
import { directionEvidence } from '../advisor-direction-evidence.mjs';
import { advisorEvidence, checkEvidenceClaims } from '../advisor-evidence.mjs';
import { advisorContradictions } from '../advisor-factual-checks.mjs';
import { baselineSystem, editorialSystem } from '../advisor-v069.mjs';
import { prompts692, evidence692 } from '../advisor-v0692.mjs';
import { managementPrompt, semanticEvidence } from '../advisor-v0693.mjs';
import { references, judgePrompt } from './v0693-calibration.mjs';
import { cases as previousHoldout } from './v0692-holdout.mjs';
const messages = (system, payload) => [{ role:'system', content:system }, { role:'user', content:JSON.stringify(payload) }];
import { developmentFixtures } from './v066-cases.mjs';
import { cases as old } from './v068-holdout.mjs';
import { reservedCases } from './v066-holdout.mjs';
import { cases as extra } from './cases.mjs';

const phase = process.argv[2];
const dir = new URL('../advisor-optimization.local/v0693/', import.meta.url);
const file = (name) => new URL(name + '.json', dir);
const read = async (name) => JSON.parse(await readFile(file(name), 'utf8'));
const write = (name, data) => writeFile(file(name), JSON.stringify(data, null, 2), { flag: 'wx' });
const hash = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const independent = new URL('v0693-holdout.mjs', import.meta.url);
const seal = async () => hash((await readFile(independent, 'utf8')).replace(/\r\n/g, '\n'));
const rubric = [25,25,15,15,10,10];
const criteria = 'business implications, concision, natural language, human judgment, adaptive thinking, strategic alignment';
const words = (draft) => draft?.trim().split(/\s+/).length ?? 0;

async function main() {
 await mkdir(dir, { recursive: true });
 if (phase === 'freeze') {
   await read('development');
   await write('frozen', {seal:await seal(), prompt:hash(managementPrompt)});
   return;
 }
 if (!['calibration','contrast','development','holdout','repeat'].includes(phase) || process.env.SCENARIO_OPTIMIZATION_LIVE !== '1') throw Error('Explicit live flag and phase required');
 const workbook = async (path, id) => (await readFile(path,'utf8')).trim().split(/\r?\n/).map(JSON.parse).find((row) => row.id === id);
 const capital = await workbook(process.env.SCENARIO_V066_CAPITAL_EVIDENCE,'capital-baseline');
 const revised = await workbook(process.env.SCENARIO_V069_REVISED,'revised-capital-alternative');
 const supplier = developmentFixtures.find(({id}) => id === 'supplier');
 const warranty = old.find(({id}) => id === 'warranty');
 const pumping = previousHoldout.find(({id})=>id==='pumping-station');
 const dev = [capital,revised,supplier,warranty,pumping,reservedCases[0],...developmentFixtures.filter(({id}) =>
   ['risk-protect','risk-capture','market-upside','pricing','low','multiple','no-strategy','irreversible','nonlinear'].includes(id)),
   extra.find(({id}) => id === 'operating-cost')];
 const frozen = ['holdout','repeat'].includes(phase) ? await read('frozen') : null;
 if (frozen && (frozen.seal !== await seal() || frozen.prompt !== hash(managementPrompt))) throw Error('Freeze mismatch');
 if (!['calibration','contrast'].includes(phase)) { await read('calibration'); await read('contrast'); }
 const cases = ['calibration','contrast'].includes(phase) ? dev.filter(({id})=>Object.hasOwn(references,id)) :
   phase==='holdout' ? (await import(independent)).cases : phase==='repeat' ? [supplier,warranty,pumping,reservedCases[0]] : dev;
 const prior = ['calibration','development'].includes(phase)
   ? JSON.parse(await readFile(new URL('../advisor-optimization.local/v0692/development.json',import.meta.url),'utf8')).rows : [];
 const captured = (await readFile(process.env.SCENARIO_V0693_INSIGHTS,'utf8')).trim().split(/\r?\n/).map(JSON.parse);
 for (const id of [capital.id,revised.id]) if(!captured.find((row)=>row.id===id)?.discoverInsights.length) throw Error('Missing workbook Discover Insights: '+id);
 let observed;
 const budget = await openEvaluationBudget(fileURLToPath(new URL('../../forecasting-coach/dist/coach-ai-eval-v0693-' + phase + '/',import.meta.url)),
  { key:process.env.OPENAI_API_KEY,maxCalls:Math.min(100,cases.length*9),maxMicros:1_000_000,async transport(url,options) {
   const response=await fetch(url,options);
   const packet=await response.clone().json().catch(()=>null);
   observed={ status:response.status, model:packet?.model, code:packet?.error?.code, state:packet?.status };
   return response;
  }});
 try {
  async function call(id, kind, input) {
   if (boundAdvisorInputTokens({input}) > 4096) return { unavailable:'input envelope' };
   const name=hash([phase,id,kind,input]);
   const cached=await read(name).catch((error)=>{if(error.code!=='ENOENT')throw error;});
   if(cached)return cached;
   const before=budget.snapshot(),start=performance.now();
   observed=null;
   let draft,unavailable;
   try { draft=await budget.complete(input,640); }
   catch(error) {
    if(observed?.status===400 && observed.code==='invalid_prompt'){await budget.carryReservation();unavailable='rejected prompt';}
    else if(observed?.state==='incomplete')unavailable='incomplete output';
    else if(error.name==='TimeoutError' && budget.snapshot().reservedMicros) {
      await budget.carryReservation();
      unavailable='provider timeout; reservation carried';
    }
    else throw error;
   }
   const after=budget.snapshot();
   if(draft && observed.model!=='gpt-6-luna')throw Error('Wrong provider model');
   const result={draft,unavailable,kind,...observed,ms:Math.round(performance.now()-start),
    input:after.inputTokens-before.inputTokens,output:after.outputTokens-before.outputTokens,cost:after.spentMicros-before.spentMicros};
   await write(name,result); return result;
  }
  async function pair(id,kind,left,right,fixed) {
   if(!left || !right)return null;
   const flip=parseInt(hash([phase,id,kind]).slice(0,2),16)%2;
   const scores=rubric;
   const payload={a:flip?right:left,b:flip?left:right,...fixed};
   let input=messages(judgePrompt,payload);
   if (boundAdvisorInputTokens({input}) > 4096 && fixed.discoverInsights.source === 'captured Coach') {
    const excerpt = { ...fixed.discoverInsights, text: fixed.discoverInsights.text.map((line)=>line.length>135?line.slice(0,134)+'…':line) };
    input=messages(judgePrompt,{...payload,discoverInsights:excerpt});
   }
   const response=await call(id,'judge-'+kind,input);
   try {
    const parsed=JSON.parse(response.draft.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi,''));
    if(!['A','B','tie'].includes(parsed.winner)||[parsed.a,parsed.b].some((values)=>!Array.isArray(values)||values.length!==scores.length||values.some((n)=>!Number.isInteger(n)||n<0||n>5))) return {response};
    return {response,scores:flip?[parsed.b,parsed.a]:[parsed.a,parsed.b],winner:parsed.winner==='tie'?'tie':(parsed.winner==='A')===Boolean(flip)?'right':'left',why:parsed.why,loss:parsed.loss};
   }catch{return {response};}
  }
  const rows=[];
  for(const {id,facts,businessContext} of cases){
   const evidence=semanticEvidence(facts,businessContext);
   const actual=captured.find((entry)=>entry.id===id)?.discoverInsights;
   const insights=actual ?? [
    ...facts.outcomes.map(({scenario,original,alternative})=>scenario+': '+original+(alternative===undefined?'':' to '+alternative)),
    ...(facts.sensitivity ? [facts.sensitivity.variable+': outcome spread '+facts.sensitivity.spread+
     (facts.sensitivity.nextSpread===undefined?'':', next spread '+facts.sensitivity.nextSpread)] : []),
    ...(facts.exploration ? ['Automatic screen: '+facts.exploration.variable+'; tested extremes only.'] : []),
   ];
   const fixed={strategy:businessContext,economicEvidence:{objective:facts.objective,direction:facts.direction,outcomes:facts.outcomes.map(({scenario,original,alternative})=>[scenario,original,alternative]),reference:facts.reference},
     discoverInsights:{source:actual?'captured Coach':'synthetic equivalent',text:insights.map((line)=>line.length>275?line.slice(0,274)+'…':line)}};
   const row={id,evidence,reviewContext:fixed};
   if (phase==='contrast') {
    const rows=facts.outcomes.map(({scenario,original,alternative})=>scenario+' is '+original+
      (alternative===undefined?'':' for the original and '+alternative+' for the alternative')+'.');
    const recap='The objective is '+facts.objective+'. The reference is '+facts.reference+'. '+rows.join(' ')+
      (facts.sensitivity?' The outcome spread for '+facts.sensitivity.variable+' is '+facts.sensitivity.spread+'.':'');
    row.outputs=[{draft:recap},{draft:references[id]}];
   } else if (phase==='calibration') {
    row.outputs=[{draft:prior.find((entry)=>entry.id===id).outputs[2].draft},{draft:references[id]}];
   } else {
    const variants=[
      ['editorial',editorialSystem,directionEvidence(facts,businessContext)],
      ['adaptive',prompts692.adaptive,evidence692(facts,businessContext)],
      ['management',managementPrompt,evidence],
    ];
    row.outputs=[];
    const previous=prior.find((entry)=>entry.id===id && JSON.stringify(entry.evidence)===JSON.stringify(evidence692(facts,businessContext)));
    for(const [kind,prompt,payload] of variants){
     const saved=previous?.outputs[kind==='editorial'?0:kind==='adaptive'?2:-1];
     row.outputs.push(saved?.draft ? {...saved,source:'matched V0.692 live draft'} : await call(id,kind,messages(prompt,payload)));
    }
   }
   row.reviews=[];
   for(let i=0;i<row.outputs.length-1;i++)row.reviews.push(await pair(id,'compare-'+i,row.outputs[i].draft,row.outputs.at(-1).draft,fixed));
   row.audit=row.outputs?.map(({draft})=>draft&&{ automated:checkEvidenceClaims(advisorEvidence(facts,businessContext),draft),contradictions:advisorContradictions(facts,draft,businessContext),words:words(draft)});
   rows.push(row); console.log(phase,id);
  }
  await write(phase,{phase,rows,receipt:budget.snapshot()});
  console.log(JSON.stringify(budget.snapshot()));
 }finally{await budget.close();}
}
main().catch((error)=>{console.error(error.message);process.exitCode=1;});
