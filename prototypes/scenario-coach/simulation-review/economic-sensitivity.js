import { validateDistribution } from './distributions.js';

function integrate(f, lo, hi) {
  const area = (a,b,fa,fm,fb) => (b-a)*(fa+4*fm+fb)/6;
  function split(a,b,fa,fm,fb,whole,tol,depth) {
    const m=(a+b)/2, fl=f((a+m)/2), fr=f((m+b)/2);
    const left=area(a,m,fa,fl,fm), right=area(m,b,fm,fr,fb);
    const delta=left+right-whole;
    if (!depth || Math.abs(delta) <= 15*tol) return left+right+delta/15;
    return split(a,m,fa,fl,fm,left,tol/2,depth-1)+split(m,b,fm,fr,fb,right,tol/2,depth-1);
  }
  const fa=f(lo), fm=f((lo+hi)/2), fb=f(hi);
  return split(lo,hi,fa,fm,fb,area(lo,hi,fa,fm,fb),1e-12,22);
}

export function sensitivityPoints(distribution) {
  const {kind, parameters:p}=validateDistribution(distribution);
  if (kind==='normal') {
    const distance=1.2815515655446004*p.standardDeviation;
    return {mean:p.mean, p10:p.mean-distance, p90:p.mean+distance};
  }
  const {minimum,maximum,mode}=p, width=maximum-minimum;
  const point=t=>minimum+width*t;
  if (kind==='uniform') return {mean:point(.5),p10:point(.1),p90:point(.9)};
  const location=(mode-minimum)/width;
  if (kind==='triangular') {
    const q=f=>point(f<location ? Math.sqrt(f*location) : 1-Math.sqrt((1-f)*(1-location)));
    return {mean:point((1+location)/3),p10:q(.1),p90:q(.9)};
  }
  const kernel=t=>t**(4*location)*(1-t)**(4*(1-location));
  const total=integrate(kernel,0,1);
  const q=p=>{
    let low=0,high=1;
    for (let i=0;i<40;i++) {
      const mid=(low+high)/2;
      if (integrate(kernel,0,mid)<p*total) low=mid;
      else high=mid;
    }
    return point((low+high)/2);
  };
  return {mean:point((1+4*location)/6),p10:q(.1),p90:q(.9)};
}

export function economicSensitivity(engine, uncertainties, output) {
  const inputs=uncertainties.map(item=>({...item,...sensitivityPoints(item.distribution)}));
  const evaluate = (index,value) => {
    const outcome=engine.run(inputs.map((item,i)=>({...item.input,value:i===index ? value : item.mean}))).get(output);
    if (!Number.isFinite(outcome)) throw Error('An expected-input or percentile endpoint evaluation is invalid.');
    return outcome;
  };
  const reference=evaluate();
  const curves=inputs.map(({title,key,p10,p90},i)=>{
    const lowInput=evaluate(i,p10), highInput=evaluate(i,p90);
    return {variable:{title,key}, p10,p90, lowInput,highInput,min:Math.min(lowInput,highInput),
      max:Math.max(lowInput,highInput),spread:Math.abs(highInput-lowInput)};
  }).sort((a,b)=>b.spread-a.spread);
  return {reference,curves};
}
