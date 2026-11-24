import { cases } from './v071-holdout.mjs';

const source = cases.find(({ id }) => id === 'solar-lease');
export const timingCases = [
  { ...source, id: 'fixed-commitment', businessContext: 'The entire lease must be signed by Friday and cannot change after signature. Full demand arrives next quarter. Preserve liquidity.' },
  { ...source, id: 'adjustable-commitment', businessContext: 'The first lease must be signed by Friday. Later sites can be added each quarter after contracted demand is observed. Preserve liquidity.' },
  { ...source, id: 'installed-commitment', businessContext: 'The 12 sites are already leased and cannot be surrendered. Operating shifts can be adjusted monthly. Preserve liquidity.' },
  { ...source, id: 'growth-deadline', businessContext: 'The developer will offer unreserved sites to a competitor on Friday. Only signed orders are available before the deadline. Protect market access.' },
];
