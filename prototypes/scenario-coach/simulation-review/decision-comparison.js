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
