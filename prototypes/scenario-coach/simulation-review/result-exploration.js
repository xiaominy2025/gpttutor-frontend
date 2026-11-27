import { expectedOutcome, summarize } from './outcomes.js';

export function updateTarget(view, targetKey, outcomes) {
  if (view.targetKey === targetKey && view.targetCustom) return view;
  return {...view, targetKey, targetCustom:false, targetText:String(expectedOutcome(outcomes))};
}

export function outcomeDomain(min, max) {
  const scale = Math.max(Math.abs(min), Math.abs(max)) || 1;
  const start = min / scale, end = max / scale;
  return {
    constant:min === max,
    position: value => min === max ? .5 : (value / scale - start) / (end - start),
    value: t => t <= 0 ? min : t >= 1 ? max : min * (1-t) + max * t,
  };
}

export function histogram(outcomes, reference) {
  const axis = outcomeDomain(outcomes[0], outcomes.at(-1));
  const size = axis.constant ? 1 : Math.min(14, Math.max(4, Math.ceil(Math.sqrt(outcomes.length))));
  const bins = Array.from({length:size}, (_, i) => ({start:i/size,end:(i+1)/size,count:0,below:0}));
  for (const value of outcomes) {
    const index = Math.min(size-1, Math.floor(axis.position(value)*size));
    bins[index].count++;
    if (value < reference) bins[index].below++;
  }
  return bins;
}

export function probabilityTicks(peak) {
  const raw = peak / 4;
  const order = 10 ** Math.floor(Math.log10(raw));
  const step = [1,2,2.5,5,10].map(value=>value*order).find(value=>value>=raw);
  const intervals = Math.max(2,Math.ceil(peak/step-1e-10));
  return Array.from({length:intervals+1}, (_,i)=>i*step);
}

export function likelihood(outcomes, target) {
  const {probability} = summarize(outcomes, 80, target, 'max');
  return {below:1-probability, atOrAbove:probability};
}
