import { execFileSync } from 'node:child_process';
import { advisorInput, advisorOutput, advisorOutputLimit, validateAdvice } from '../advisor-narrative.js';
import { cases } from './cases.mjs';

const key=process.env.OPENAI_API_KEY;
if (!key) throw Error('The local OpenAI credential is unavailable.');
const model=process.env.OPTIMIZATION_ADVISOR_MODEL || 'gpt-6-luna';
const baseline='ccbc00238a86457b12b9dfb68c396f0900c8fe48';
function previousModule(file,replacements) {
  const script=execFileSync('git',['show',baseline+':prototypes/optimization-coach/'+file],{encoding:'utf8'});
  const resolved=script.replace(/from '(\.\/[^']+)'/g,(_,path)=>"from '"+(replacements[path] ?? new URL('../'+path.slice(2),import.meta.url).href)+"'");
  return 'data:text/javascript;base64,'+Buffer.from(resolved).toString('base64');
}
const old=await import(previousModule('advisor-narrative.js',{
  './advisor-facts.js':previousModule('advisor-facts.js',{}),
}));

const versions=process.argv.includes('--revised') ? ['revised'] : process.argv.includes('--baseline') ? ['baseline'] : ['baseline','revised'];
const selected=process.argv.slice(2).filter(value=>!value.startsWith('--'));
for (const {id,request} of cases.filter(item=>!selected.length || selected.includes(item.id))) {
  for (const version of versions) {
    const input=version==='baseline' ? old.advisorInput(request) : advisorInput(request);
    const response=await fetch('https://api.openai.com/v1/responses',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({model,store:false,max_output_tokens:version==='baseline' ? 1500 : advisorOutputLimit,input}),
    });
    if (!response.ok) { console.log(JSON.stringify({id,version,provider:response.status})); process.exitCode=1; break; }
    const result=await response.json();
    let draft;
    try {
      draft=advisorOutput(result);
      const sections=(version==='baseline' ? old.validateAdvice : validateAdvice)(draft,request);
      console.log(JSON.stringify({id,version,provider:'completed',evidence:'accepted',draft,sections}));
    } catch (error) {
      console.log(JSON.stringify({id,version,provider:result.status,evidence:'rejected',
        reason:error.rule ?? error.message,completionReason:result.incomplete_details?.reason,draft}));
    }
  }
  if (process.exitCode) break;
}
