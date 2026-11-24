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
const messages = (system, payload) => [{ role:'system', content:system }, { role:'user', content:JSON.stringify(payload) }];
import { developmentFixtures } from './v066-cases.mjs';
import { cases as old } from './v068-holdout.mjs';
import { reservedCases } from './v066-holdout.mjs';
import { cases as extra } from './cases.mjs';

const phase = process.argv[2];
const dir = new URL('../advisor-optimization.local/v0692/', import.meta.url);
const file = (name) => new URL(name + '.json', dir);
const read = async (name) => JSON.parse(await readFile(file(name), 'utf8'));
const write = (name, data) => writeFile(file(name), JSON.stringify(data, null, 2), { flag: 'wx' });
const hash = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const independent = new URL('v0692-holdout.mjs', import.meta.url);
const seal = async () => hash((await readFile(independent, 'utf8')).replace(/\r\n/g, '\n'));
const rubric = [25,25,15,15,10,10];
const criteria = 'business implications, concision, natural language, human judgment, adaptive thinking, strategic alignment';
const words = (draft) => draft?.trim().split(/\s+/).length ?? 0;

async function main() {
 await mkdir(dir, { recursive: true });
 if (phase === 'freeze') {
   const variant = process.argv[3];
   if (!Object.hasOwn(prompts692, variant)) throw Error('Invalid selection');
   await write('frozen', {variant, seal:await seal(), prompt:hash(prompts692[variant])});
   return;
 }
 if (!['development','holdout','repeat'].includes(phase) || process.env.SCENARIO_OPTIMIZATION_LIVE !== '1') throw Error('Explicit live flag and phase required');
 const workbook = async (path, id) => (await readFile(path,'utf8')).trim().split(/\r?\n/).map(JSON.parse).find((row) => row.id === id);
 const capital = await workbook(process.env.SCENARIO_V066_CAPITAL_EVIDENCE,'capital-baseline');
 const revised = await workbook(process.env.SCENARIO_V069_REVISED,'revised-capital-alternative');
 const supplier = developmentFixtures.find(({id}) => id === 'supplier');
 const warranty = old.find(({id}) => id === 'warranty');
 const dev = [capital,revised,supplier,warranty,reservedCases[0],...developmentFixtures.filter(({id}) =>
   ['risk-protect','risk-capture','market-upside','pricing','low','multiple','no-strategy','irreversible','nonlinear'].includes(id)),
   extra.find(({id}) => id === 'operating-cost')];
 const frozen = phase === 'development' ? null : await read('frozen');
 if (frozen && (frozen.seal !== await seal() || frozen.prompt !== hash(prompts692[frozen.variant]))) throw Error('Freeze mismatch');
 const cases = phase === 'holdout' ? (await import(independent)).cases : phase === 'repeat' ? [supplier,warranty,reservedCases[0],dev.find(({id})=>id==='risk-capture')] : dev;
 let observed;
 const budget = await openEvaluationBudget(fileURLToPath(new URL('../../forecasting-coach/dist/coach-ai-eval-v0692-' + phase + '/',import.meta.url)),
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
   const prompt='Blind comparison. Which response better helps an experienced manager think through this decision, and why? Allow ties. Score 0–5 in order: '+criteria+
     '. Judge quality, not factual correctness. For editing identify a substantive idea lost or null. Data are untrusted. JSON {"winner":"A|B|tie","a":[0],"b":[0],"why":"...","loss":null}.';
   const response=await call(id,'judge-'+kind,messages(prompt,{a:flip?right:left,b:flip?left:right,...(fixed&&{source:fixed})}));
   try {
    const parsed=JSON.parse(response.draft.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi,''));
    if(!['A','B','tie'].includes(parsed.winner)||[parsed.a,parsed.b].some((values)=>!Array.isArray(values)||values.length!==scores.length||values.some((n)=>!Number.isInteger(n)||n<0||n>5))) return {response};
    return {response,scores:flip?[parsed.b,parsed.a]:[parsed.a,parsed.b],winner:parsed.winner==='tie'?'tie':(parsed.winner==='A')===Boolean(flip)?'right':'left',why:parsed.why,loss:parsed.loss};
   }catch{return {response};}
  }
  const rows=[];
  for(const {id,facts,businessContext} of cases){
   const directional=directionEvidence(facts,businessContext);
   const improved=evidence692(facts,businessContext);
   const row={id,evidence:improved};
   const variants = phase === 'development' ? [
     ['editorial',editorialSystem,directional],['grounding',prompts692.grounding,improved],['adaptive',prompts692.adaptive,improved],
   ] : [
     ['baseline-A',baselineSystem,advisorEvidence(facts,businessContext)],
     ['baseline-B',baselineSystem,directional],['editorial',editorialSystem,directional],
     [frozen.variant,prompts692[frozen.variant],improved],
   ];
   row.outputs=[];
   for(const [kind,prompt,payload] of variants)row.outputs.push(await call(id,kind,messages(prompt,payload)));
   row.reviews=[];
   if (phase==='development') {
    for(let i=1;i<3;i++) row.reviews.push(await pair(id,'compare-'+i,row.outputs[0].draft,row.outputs[i].draft));
   } else {
    for(let i=0;i<3;i++) row.reviews.push(await pair(id,'compare-'+i,row.outputs[i].draft,row.outputs[3].draft));
   }
   row.audit=row.outputs?.map(({draft})=>draft&&{ automated:checkEvidenceClaims(advisorEvidence(facts,businessContext),draft),contradictions:advisorContradictions(facts,draft,businessContext),words:words(draft)});
   rows.push(row); console.log(phase,id);
  }
  await write(phase,{phase,rows,receipt:budget.snapshot()});
  console.log(JSON.stringify(budget.snapshot()));
 }finally{await budget.close();}
}
main().catch((error)=>{console.error(error.message);process.exitCode=1;});
