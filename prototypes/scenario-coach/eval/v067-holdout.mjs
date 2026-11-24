// Reserved separately from development and V0.66 validation.
const records = [
  ['cold-storage', 'Operating cost', 'min', 'Cold rooms leased', [128, 170, 285], [145, 169, 229], 'Spoilage exposure', 'Lease capacity is indivisible. Validate backup space before committing.'],
  ['subscription', 'Contribution', 'max', 'Subscription price', [105, 175, 248], [83, 189, 308], 'Renewals', 'Existing customers value continuity; a contract renewal window is approaching.'],
  ['packing-line', 'Incremental profit', 'max', 'Packing lines', [-85, 172, 184], null, 'Fulfilled orders', 'Maintaining delivery service is important. Procurement lead times are uncertain.'],
  ['returns', 'Operating cost', 'min', 'Returns centers', [103, 108, 111], [101, 106, 109], 'Return volume', 'Management has limited time for this decision.'],
  ['carrier', 'Contribution', 'max', 'Carrier commitments', [32, 138, 390], [71, 127, 237], 'Booked shipments', 'Protect cash while retaining access to a growing region.'],
  ['specialty-coverage', 'Contribution', 'max', 'Coverage allocation', [86, 158, 233], [103, 160, 210], 'Retention', 'Retention and turnaround time both matter.'],
];

export const cases = records.map(([id, objective, direction, variable, original, manual, uncertainty, businessContext]) => ({
  id, source: 'synthetic fresh holdout', businessContext, facts: {
    objective, direction, format: '', reference: 'Planning case', zeroIsMeaningful: objective === 'Incremental profit',
    outcomes: ['Case A', 'Planning case', 'Case C'].map((scenario, i) => ({
      scenario, original: original[i], ...(manual && { alternative: manual[i] }),
    })),
    decision: [{ variable, original: 10, ...(manual && { alternative: 8 }), format: '' }],
    alternative: manual ? { range: [Math.min(...manual), Math.max(...manual)] } : null,
    sensitivity: { variable: uncertainty, inputFormat: '', range: [50, 150],
      spread: Math.max(...original) - Math.min(...original), crossings: [], flat: null,
      ...(id === 'specialty-coverage' && { nextSpread: 145 }) },
  },
}));
