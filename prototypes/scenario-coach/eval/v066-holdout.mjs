// Reserved before reference writing. The development runner never imports this module.
const records = [
  ['fleet-renewal', 'Operating cost', 'min', 'Renewed vehicles', 10, 7, [120, 160, 245], [135, 157, 201], 'Repair frequency', 'Replacement contracts must be signed together.'],
  ['membership', 'Contribution', 'max', 'Membership price', 30, 35, [70, 118, 160], [64, 126, 195], 'Renewal rate', 'Keep long-tenure customers while financing service improvements.'],
  ['inventory', 'Contribution', 'max', 'Safety stock', 12, 16, [92, 94, 96], [89, 95, 103], null, 'Storage space is contested by another team.'],
  ['distribution', 'Operating cost', 'min', 'Routes contracted', 4, 5, [95, 125, 191], [99, 115, 146], 'Shipment volume', 'Service to remote customers is important.'],
];

export const reservedCases = records.map(([id, objective, direction, variable, original, alternative, values, adjusted, uncertainty, businessContext]) => ({
  id, businessContext, source: 'synthetic independent holdout', facts: {
    objective, direction, format: '', reference: 'Reference', zeroIsMeaningful: false,
    outcomes: ['Low volume', 'Reference', 'High volume'].map((scenario, i) =>
      ({ scenario, original: values[i], alternative: adjusted[i] })),
    decision: [{ variable, original, alternative, format: '' }],
    alternative: { range: [Math.min(...adjusted), Math.max(...adjusted)] },
    sensitivity: uncertainty ? { variable: uncertainty, inputFormat: '', range: [50, 150], spread: values[2] - values[0], crossings: [], flat: null } : null,
  },
}));
