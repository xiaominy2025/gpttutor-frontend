const rows = [
 ['foundry', 'Margin', 'max', [30, 180, 490], [-45, 217, 702], 'Order backlog', 'A time-limited supply contract could secure market access.'],
 ['clinic', 'Operating cost', 'min', [240, 170, 130], [190, 181, 145], 'Urgent referrals', 'Minimum staffing is mandatory and shifts cannot be staged.'],
 ['timber', 'Net present value', 'max', [-300, 220, 380], [-80, 190, 265], 'Sale prices', 'The board prioritizes retaining covenant headroom.'],
 ['laundry', 'Energy cost', 'min', [51, 50, 48], [50, 50, 48], 'Batch cycles', 'Management has little time to study this choice.'],
 ['water', 'Total cost', 'min', [430, 280, 210], [370, 279, 244], 'Peak flow', 'Both discharge limits and service continuity matter.'],
 ['publish', 'Contribution', 'max', [-90, 121, 270], null, 'Renewals', 'No early release is permitted under the proposal.'],
 ['rail', 'Annual cost', 'min', [310, 178, 104], [218, 166, 150], 'Service failures', 'Fleet utilization matters independently of service failures.'],
 ['cold-storage-port', 'Income', 'max', [21, 170, 220], [55, 150, 229], 'Throughput', ''],
];
export const cases = rows.map(([id, objective, direction, original, alternative, variable, businessContext]) => ({
 id, businessContext, facts: { objective, direction, format: '', zeroIsMeaningful: false, reference: 'Planning',
 outcomes: ['Stress', 'Planning', 'Opportunity'].map((scenario, i) => ({
   scenario, original: original[i], ...(alternative && { alternative: alternative[i] }),
 })),
 decision: [{ variable: 'Commitment', original: 12, ...(alternative && { alternative: 8 }), format: '' }],
 alternative: alternative ? { range: [Math.min(...alternative), Math.max(...alternative)] } : null,
 sensitivity: { variable, range: [40,120], spread: Math.max(...original) - Math.min(...original), crossings: [], flat: null,
  ...(id === 'rail' && { nextSpread: 201 }) },
 },
}));
