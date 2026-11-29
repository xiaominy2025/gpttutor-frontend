import { execFileSync } from 'node:child_process';
import { advisorInput, advisorOutput, validateAdvice } from '../advisor-narrative.js';
import { cases } from './cases.mjs';

const key=process.env.OPENAI_API_KEY;
if (!key) throw Error('The local OpenAI credential is unavailable.');
const model=process.env.OPTIMIZATION_ADVISOR_MODEL || 'gpt-6-luna';
const baseline=execFileSync('git',['show','06635b24131216d3112152a4de3d20ee2aff4593:prototypes/optimization-coach/advisor-preview.js'],{encoding:'utf8'});
const baselineScript=baseline.slice(baseline.indexOf('const headings'),baseline.indexOf('export function advisorPreview'))
  .replace('export function validateAdvice','function validateAdvice');
const { fmt,pct,approximatePct }=await import('../management.js');
const old=new Function('fmt','pct','approximatePct',baselineScript+'return {system,validateAdvice};')(fmt,pct,approximatePct);

const versions=process.argv.includes('--revised') ? ['revised'] : ['baseline','revised'];
const selected=process.argv.slice(2).filter(value=>value!=='--revised');
for (const {id,request} of cases.filter(item=>!selected.length || selected.includes(item.id))) {
  for (const version of versions) {
    const input=version==='baseline' ? [{role:'developer',content:old.system},{role:'user',content:JSON.stringify(request)}] : advisorInput(request);
    const response=await fetch('https://api.openai.com/v1/responses',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({model,store:false,max_output_tokens:version==='baseline' ? 850 : 1100,input}),
    });
    if (!response.ok) { console.log(JSON.stringify({id,version,provider:response.status})); process.exitCode=1; break; }
    const result=await response.json();
    let draft;
    try {
      draft=advisorOutput(result);
      const sections=(version==='baseline' ? old.validateAdvice : validateAdvice)(draft,request);
      console.log(JSON.stringify({id,version,provider:'completed',evidence:'accepted',sections}));
    } catch (error) {
      console.log(JSON.stringify({id,version,provider:result.status,evidence:'rejected',
        reason:error.rule ?? error.message,completionReason:result.incomplete_details?.reason,draft}));
    }
  }
  if (process.exitCode) break;
}
