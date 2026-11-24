import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { openEvaluationBudget } from '../../forecasting-coach/eval/local-provider.mjs';
import { boundAdvisorInputTokens } from '../../forecasting-coach/alpha-advisor-provider.mjs';
import { directionEvidence } from '../advisor-direction-evidence.mjs';
import { advisorEvidence, checkEvidenceClaims } from '../advisor-evidence.mjs';
import { advisorContradictions } from '../advisor-factual-checks.mjs';
import { baselineSystem, editorialSystem } from '../advisor-v069.mjs';
import { reasoningPrompts, editorPrompts, reasoningEvidence, readConsiderations, editingInput, messages } from '../advisor-v0691.mjs';
import { developmentFixtures } from './v066-cases.mjs';
import { cases as old } from './v068-holdout.mjs';
import { reservedCases } from './v066-holdout.mjs';
import { cases as extra } from './cases.mjs';

const phase = process.argv[2];
const dir = new URL('../advisor-optimization.local/v0691/', import.meta.url);
const file = (name) => new URL(name + '.json', dir);
const read = async (name) => JSON.parse(await readFile(file(name), 'utf8'));
const write = (name, data) => writeFile(file(name), JSON.stringify(data, null, 2), { flag: 'wx' });
const hash = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const independent = new URL('v0691-holdout.mjs', import.meta.url);
const seal = async () => hash((await readFile(independent, 'utf8')).replace(/\r\n/g, '\n'));
const rubric = { reasoning: [30,25,25,20], editing: [35,30,25,10], end: [25,25,15,15,10,10] };
const criteria = {
 reasoning: 'business implications, human judgment, adaptive thinking, strategic alignment',
 editing: 'preservation of substantive insights, concision, natural language, coherence',
 end: 'business implications, concision, natural language, human judgment, adaptive thinking, strategic alignment',
};
const words = (draft) => draft?.trim().split(/\s+/).length ?? 0;

async function main() {
 await mkdir(dir, { recursive: true });
 if (phase === 'freeze') {
   const [reason, editor] = process.argv.slice(3).map(Number);
   if (![0,1].includes(reason) || ![0,1].includes(editor)) throw Error('Invalid selection');
   await write('frozen', { reason, editor, seal: await seal(), prompt: hash([reasoningPrompts[reason], editorPrompts[editor]]) });
   return;
 }
 if (!['reasoning','editing','end','holdout','repeat'].includes(phase) || process.env.SCENARIO_OPTIMIZATION_LIVE !== '1') throw Error('Explicit live flag and phase required');
 const workbook = async (path, id) => (await readFile(path,'utf8')).trim().split(/\r?\n/).map(JSON.parse).find((row) => row.id === id);
 const capital = await workbook(process.env.SCENARIO_V066_CAPITAL_EVIDENCE,'capital-baseline');
 const revised = await workbook(process.env.SCENARIO_V069_REVISED,'revised-capital-alternative');
 const supplier = developmentFixtures.find(({id}) => id === 'supplier');
 const warranty = old.find(({id}) => id === 'warranty');
 const dev = [capital,revised,supplier,warranty,reservedCases[0],...developmentFixtures.filter(({id}) =>
   ['risk-protect','risk-capture','market-upside','pricing','low','multiple','no-strategy','irreversible','nonlinear'].includes(id)),
   extra.find(({id}) => id === 'operating-cost')];
 const reason = Number(process.argv[3]);
 const frozen = ['end','holdout','repeat'].includes(phase) ? await read('frozen') : null;
 if (frozen && (frozen.seal !== await seal() || frozen.prompt !== hash([reasoningPrompts[frozen.reason],editorPrompts[frozen.editor]]))) throw Error('Freeze mismatch');
 const cases = phase === 'holdout' ? (await import(independent)).cases : phase === 'repeat' ? [supplier,warranty,reservedCases[0]]
   : phase === 'editing' ? dev.filter(({ id }) => ['capital-baseline','revised-capital-alternative','supplier',
     'fleet-renewal','market-upside','risk-protect','risk-capture','no-strategy','multiple','irreversible','operating-cost'].includes(id))
   : phase === 'end' ? dev.slice(0,10) : dev;
 const previous = phase === 'editing' ? await read('reasoning') : null;
 const priorDevelopment = phase === 'end' ? await Promise.all(['controls','A'].map(async (name) =>
  JSON.parse(await readFile(new URL('../advisor-optimization.local/v069/' + name + '.json', import.meta.url), 'utf8')).rows)) : null;
 let observed;
 const budget = await openEvaluationBudget(fileURLToPath(new URL('../../forecasting-coach/dist/coach-ai-eval-v0691-r2-' + phase + '/',import.meta.url)),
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
   const scores=rubric[kind==='reasoning'||kind==='editing'?kind:'end'];
   const prompt='Blind comparison. Which response better helps an experienced manager think through this decision, and why? Allow ties. Score 0–5 in order: '+criteria[kind==='reasoning'||kind==='editing'?kind:'end']+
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
   const evidence=reasoningEvidence(facts,businessContext);
   async function generateReason(index, retry = false){
    const result=await call(id,'reason-'+index+(retry?'-retry':''),messages(reasoningPrompts[index],evidence));
    return {...result,validated:result.draft?readConsiderations(result.draft,evidence,facts):null};
   }
   const row={id,evidence};
   if(phase==='reasoning'){
    row.outputs=[await generateReason(0),await generateReason(1)];
    row.reviews=[await pair(id,phase,...row.outputs.map((r)=>r.validated&&JSON.stringify(r.validated)))];
   }else if(phase==='editing'){
    const record=previous.rows.find((item)=>item.id===id)?.outputs[reason]?.validated;
    if(record){
     row.fixed=editingInput(record,evidence);
     row.outputs=[];
     for(const [i,prompt] of editorPrompts.entries()) row.outputs.push(await call(id,'edit-'+i,messages(prompt,row.fixed)));
     row.reviews=[await pair(id,phase,...row.outputs.map((r)=>r.draft),record)];
    }
   }else{
    row.reason=await generateReason(frozen.reason);
    if(row.reason.draft && !row.reason.validated) row.reasonRetry=await generateReason(frozen.reason,true);
    const validated=row.reasonRetry?.validated ?? row.reason.validated;
    const directions=directionEvidence(facts,businessContext);
    const variants=[['baseline-A',baselineSystem,advisorEvidence(facts,businessContext)],['baseline-B',baselineSystem,directions],['editorial',editorialSystem,directions]];
    row.outputs=[];
    for(const [index,[kind,prompt,payload]] of variants.entries()){
     const prior = priorDevelopment?.[index === 2 ? 1 : 0].find((item) => item.id === id);
     const saved = prior && JSON.stringify(prior.evidence) === JSON.stringify(directions)
      ? prior.responses[index === 2 ? 0 : index] : null;
     row.outputs.push(saved?.draft ? {
      draft:saved.draft, model:saved.model, kind, source:'matched V0.69 development generation',
      ms:saved.usage.milliseconds, input:saved.usage.input, output:saved.usage.output, cost:saved.usage.microUSD,
     } : await call(id,kind,messages(prompt,payload)));
    }
    row.outputs.push(validated?await call(id,'two-step',messages(editorPrompts[frozen.editor],editingInput(validated,evidence))):{unavailable:'reasoning validation'});
    row.reviews=[];
    for(let i=0;i<3;i++)row.reviews.push(await pair(id,'end-'+i,row.outputs[i].draft,row.outputs[3].draft));
   }
   row.audit=row.outputs?.map(({draft})=>draft&&{ automated:checkEvidenceClaims(advisorEvidence(facts,businessContext),draft),contradictions:advisorContradictions(facts,draft),words:words(draft)});
   rows.push(row); console.log(phase,id);
  }
  await write(phase,{phase,rows,receipt:budget.snapshot()});
  console.log(JSON.stringify(budget.snapshot()));
 }finally{await budget.close();}
}
main().catch((error)=>{console.error(error.message);process.exitCode=1;});
