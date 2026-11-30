// Binding-only build from an immutable git archive of the owner-accepted Coach.
import {createRequire} from 'node:module';
import {build as webBuild} from 'vite';
import {build as bundle} from 'esbuild';
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const d=resolve('.artifacts/optimization-production-de69247').replaceAll('\\','/'),root=d+'/source/prototypes/optimization-coach';
const {zipSync}=createRequire(root+'/package.json')('fflate');
const source='de69247b7bd476de261a837be6a12efffff4b8b5';
// Verify the archived files used by the binding transformations against Git.
for(const p of ['app.jsx','hosted/alpha-advisor-entry.mjs','hosted/alpha-admission-entry.mjs','hosted/platform/optimization-quota-admission.mjs'])
 assert.equal(readFileSync(root+'/'+p,'utf8').replaceAll('\r\n','\n'),execFileSync('git',['show',source+':prototypes/optimization-coach/'+p],{encoding:'utf8'}).replaceAll('\r\n','\n'));
const replace=(s,a,b)=>{assert(s.includes(a),'Binding source drift: '+a);return s.replace(a,b);};
mkdirSync(d+'/generated',{recursive:true});mkdirSync(d+'/out',{recursive:true});
let admission=readFileSync(root+'/hosted/alpha-admission-entry.mjs','utf8');
admission=admission.replaceAll("from './",`from '${root}/hosted/`).replaceAll('decisiontree-alpha-staging-Data-JH4B4OFXWER5','decisiontree-prod-data').replaceAll('/decisionnavigator-alpha/','/decisionnavigator-prod/');
admission=replace(admission,"optimizationQuotaAdmission('alpha'","optimizationQuotaAdmission('prod'");
writeFileSync(d+'/generated/admission.mjs',admission);
let advisor=readFileSync(root+'/hosted/alpha-advisor-entry.mjs','utf8').replaceAll("from './",`from '${root}/hosted/`).replaceAll('8qmgd1ghdi','eoszayfkqd').replaceAll('https://d6owpirihdsus.cloudfront.net','https://www.engentlabs.com').replaceAll('/decisionnavigator-alpha/','/decisionnavigator-prod/');
advisor=replace(advisor,'  apiId,','  environment: \'prod\',\n  apiId,');
writeFileSync(d+'/generated/advisor.mjs',advisor);
const bindings={name:'production-admission-binding',setup(b){b.onLoad({filter:/optimization-quota-admission\.mjs$/},({path})=>({contents:replace(readFileSync(path,'utf8'),"if(environment!=='alpha'||!b)","if(environment!=='prod'||!b)"),loader:'js',resolveDir:dirname(path)}));}};
for(const name of ['advisor','admission']){
 await bundle({entryPoints:[d+'/generated/'+name+'.mjs'],outfile:d+'/out/'+name+'.mjs',bundle:true,platform:'node',target:'node22',format:'esm',packages:'bundle',external:['@aws-sdk/*'],plugins:[bindings]});
 writeFileSync(d+'/out/'+name+'.zip',zipSync({[name+'.mjs']:[readFileSync(d+'/out/'+name+'.mjs'),{mtime:new Date('2026-01-01T00:00:00Z')}]},{level:9}));
}
// MODE is deliberately compiled as hosted Alpha's existing API selector. Its
// relative /api/platform endpoints and WWW header are Production-compatible.
// No Alpha origin, credential or environment state is included in the browser.
await webBuild({root,configFile:false,base:'./',mode:'production',define:{'import.meta.env.MODE':JSON.stringify('alpha')},css:{postcss:{plugins:[]}},build:{outDir:d+'/frontend',emptyOutDir:true}});
let html=readFileSync(d+'/frontend/index.html','utf8');
const csp="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";
html=html.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="'+csp+'">');
writeFileSync(d+'/frontend/index.html',html);
const files={};function inspect(dir){for(const e of readdirSync(dir,{withFileTypes:true})){const p=dir+'/'+e.name;if(e.isDirectory())inspect(p);else files[p.slice(d.length+1)]=createHash('sha256').update(readFileSync(p)).digest('hex');}}
inspect(d+'/frontend');for(const n of ['advisor','admission'])files['out/'+n+'.zip']=createHash('sha256').update(readFileSync(d+'/out/'+n+'.zip')).digest('hex');
writeFileSync(d+'/manifest.json',JSON.stringify({source,productionBindingsOnly:true,csp,files},null,2));
console.log('Accepted Optimization source built with Production-only bindings.');
