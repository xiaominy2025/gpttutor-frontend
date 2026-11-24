const data = [
  ['airport-slot', 'Contribution', 'max', 'Slots committed', [-80, 125, 300], [-105, 150, 490], 'Connecting passengers', 'A competitor is exiting and the slot commitment is indivisible.'],
  ['district-heat', 'Fuel cost', 'min', 'Reserve boilers', [450, 160, 125], [320, 170, 125], 'Cold days', 'Maintain service continuity while preserving financing headroom.'],
  ['museum-hours', 'Weekly cost', 'min', 'Opening hours', [51, 50, 49], [52, 50, 49], 'Visits', 'Scheduling changes require notice and the team has limited analysis time.'],
  ['component-line', 'Contribution', 'max', 'Approved lines', [-430, 220, 395], [-180, 171, 280], 'Accepted orders', 'Protect covenant headroom. The second input is almost equally influential.'],
  ['grain-storage', 'Net revenue', 'max', 'Leased bins', [35, 137, 219], null, 'Moisture', ''],
  ['audit-vendor', 'Annual cost', 'min', 'Engagement scope', [200, 150, 107], [170, 145, 142], 'Exceptions', 'Compliance tasks cannot be interrupted.'],
  ['returns-window', 'Margin', 'max', 'Return window', [28, 191, 244], [72, 180, 212], 'Returns', 'Retention matters, but its effect is unmeasured.'],
  ['port-equipment', 'Lifetime cost', 'min', 'Units leased', [390, 223, 215], [400, 248, 233], 'Throughput', 'Storage space is constrained.'],
];
export const cases = data.map(([id, objective, direction, variable, original, comparison, uncertainty, businessContext]) => ({
  id, businessContext, source: 'synthetic reserved V0.69 holdout', facts: {
    objective, direction, format: '', reference: 'Planning', zeroIsMeaningful: false,
    outcomes: ['Stress', 'Planning', 'Opportunity'].map((scenario, i) => ({
      scenario, original: original[i], ...(comparison && { alternative: comparison[i] }),
    })),
    decision: [{ variable, original: 12, ...(comparison && { alternative: 8 }), format: '' }],
    alternative: comparison ? { range: [Math.min(...comparison), Math.max(...comparison)] } : null,
    sensitivity: { variable: uncertainty, range: [40, 120], inputFormat: '', spread: Math.max(...original) - Math.min(...original),
      crossings: [], flat: null, ...(id === 'component-line' && { nextSpread: 804 }) },
  },
}));
