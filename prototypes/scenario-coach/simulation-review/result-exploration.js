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

export function histogram(outcomes, mean) {
  const axis = outcomeDomain(outcomes[0], outcomes.at(-1));
  if (axis.constant) return [{start:.44, end:.56, count:outcomes.length, below:false}];
  const count = Math.min(14, Math.max(4, Math.ceil(Math.sqrt(outcomes.length))));
  const split = axis.position(mean);
  const edges = [...new Set([...Array.from({length:count+1}, (_,i) => i/count), split])].sort((a,b) => a-b);
  const bins = edges.slice(1).map((end,i) => ({start:edges[i], end, count:0, below:end <= split}));
  let i = 0;
  for (const value of outcomes) {
    const x = axis.position(value);
    while (i < bins.length-1 && x >= bins[i].end) i++;
    bins[i].count++;
  }
  return bins;
}

export function likelihood(outcomes, target) {
  const {probability} = summarize(outcomes, 80, target, 'max');
  return {below:1-probability, atOrAbove:probability};
}
