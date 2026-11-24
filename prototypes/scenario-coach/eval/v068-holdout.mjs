const scenarios = ['Stress case', 'Planning case', 'Opportunity case'];
const records = [
  ['sterilization', 'Annual processing cost', 'min', 'External batches', [219, 133, 112], [157, 143, 112], 'Batch failures', 'Sterility standards are mandatory and the external provider needs clearance.'],
  ['wind-service', 'Annual contribution', 'max', 'Maintenance crews', [-22, 98, 145], [-57, 141, 348], 'Booked turbines', 'The priority is to capture new territory while maintaining contractual response times.'],
  ['fleet-electric', 'Operating cost', 'min', 'Electric vans', [504, 481, 442], [508, 482, 445], 'Distance traveled', ''],
  ['orchard-lease', 'Operating income', 'max', 'Hectares leased', [-94, 87, 283], null, 'Marketable yield', 'The lease cannot be terminated early. Water access must be confirmed before signing.'],
  ['support-hours', 'Weekly staffing cost', 'min', 'Overnight agents', [129, 117, 101], [115, 111, 100], 'Ticket arrivals', 'The team must protect response times with a tight operating budget.'],
  ['warranty', 'Contribution', 'max', 'Warranty term', [37, 104, 201], [51, 103, 137], 'Claim frequency', 'Brand leadership wants a stronger customer promise while finance wants earnings stability.'],
  ['lab-equipment', 'Net present value', 'max', 'Equipment units', [63, 68, 72], [63, 69, 73], 'Completed tests', 'The lab has a narrow installation window.'],
  ['heat-treatment', 'Total cost', 'min', 'Outsourced lots', [265, 172, 124], [182, 172, 142], 'Rework rate', 'Management values continuity and needs to retain trained operators.'],
];

export const cases = records.map(([id, objective, direction, variable, original, alternative, uncertainty, businessContext]) => ({
  id, source: 'synthetic fresh V0.68 holdout', businessContext, facts: {
    objective, direction, format: '', reference: scenarios[1], zeroIsMeaningful: false,
    outcomes: scenarios.map((scenario, i) => ({
      scenario, original: original[i], ...(alternative && { alternative: alternative[i] }),
    })),
    decision: [{ variable, original: 12, ...(alternative && { alternative: 8 }), format: '' }],
    alternative: alternative ? { range: [Math.min(...alternative), Math.max(...alternative)] } : null,
    sensitivity: { variable: uncertainty, range: [40, 120], inputFormat: '',
      spread: Math.max(...original) - Math.min(...original), crossings: [], flat: null },
  },
}));
