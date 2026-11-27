import { decisionValue, suggestedDecision } from '../de-risking.js';

export function decisionSettings(original, format, saved, legacy = [], legacySelected = 0) {
  const suggested = suggestedDecision(original, '', format);
  if ((!format || /^general$/i.test(format)) && Number.isInteger(original)) suggested.step = 1;
  if (suggested.step && suggested.min !== null) {
    suggested.min = Math.floor(suggested.min);
    suggested.max = Math.ceil(suggested.max);
  }
  if (saved) return {...saved, step:suggested.step,
    value:saved.min === null ? original : decisionValue({...saved, step:suggested.step}, saved.value, original)};
  if (legacy.length) {
    suggested.min = Math.min(original, ...legacy);
    suggested.max = Math.max(original, ...legacy);
    if (suggested.min<suggested.max) suggested.value=decisionValue(suggested,legacy[legacySelected]??original,original);
  }
  return {...suggested, coverage:80};
}

export function comparisonValues(settings, original) {
  const {min,max,value,step} = settings;
  if (min === null || max === null) return [original];
  const n = step ? Math.floor((max-original)/step)-Math.ceil((min-original)/step)+1 : Infinity;
  if (step && n+(original<min||original>max?1:0) <= 6) {
    const start = Math.ceil((min-original)/step);
    return [...new Set([original, ...Array.from({length:n}, (_,i)=>original+(start+i)*step)])].sort((a,b)=>a-b);
  }
  const point = t => decisionValue(settings, min*(1-t)+max*t, original);
  const mandatory = [original,point(0),point(1)];
  const values = new Set(mandatory);
  // Fill from evenly spaced candidates, preferring the largest distance from an existing point.
  const candidates = Array.from({length:19}, (_,i)=>point((i+1)/20));
  while (values.size < 6) {
    const chosen = [...values];
    const distance = candidate => Math.min(...chosen.map(value=>Math.abs(candidate-value)));
    const next = candidates.filter(candidate=>!values.has(candidate)).sort((a,b)=>distance(b)-distance(a))[0];
    if (next === undefined) break;
    values.add(next);
  }
  if (!values.has(value)) {
    if (values.size===6) {
      const nearest = [...values].filter(candidate=>!mandatory.includes(candidate))
        .sort((a,b)=>Math.abs(a-value)-Math.abs(b-value))[0];
      values.delete(nearest);
    }
    values.add(value);
  }
  return [...values].sort((a,b)=>a-b);
}

export function bandRegions(rows) {
  const clamp = row => ({...row, split:Math.max(row.low,Math.min(row.mean,row.high))});
  const points = [clamp(rows[0])];
  for (let i=1;i<rows.length;i++) {
    const a=rows[i-1], b=rows[i];
    const crossings = ['low','high'].flatMap(edge=>{
      const from=a.mean-a[edge], to=b.mean-b[edge];
      return (from<0 && to>0) || (from>0 && to<0) ? [from/(from-to)] : [];
    }).sort((x,y)=>x-y);
    for (const t of crossings) {
      const blend=key=>a[key]*(1-t)+b[key]*t;
      points.push(clamp({value:blend('value'),mean:blend('mean'),low:blend('low'),high:blend('high')}));
    }
    points.push(clamp(b));
  }
  return points;
}

export function economicTicks(min,max) {
  if (min===max) return [min];
  const rough=max/4-min/4;
  const order=10**Math.floor(Math.log10(rough));
  const step=[1,2,2.5,5,10].map(value=>value*order).find(value=>value>=rough);
  if (!Number.isFinite(step) || step<=0) return [min,min/2+max/2,max];
  const first=Math.ceil(min/step), last=Math.floor(max/step);
  if (last-first<1 || last-first>5) return [min,min/2+max/2,max];
  return Array.from({length:last-first+1},(_,i)=>(first+i)*step);
}
