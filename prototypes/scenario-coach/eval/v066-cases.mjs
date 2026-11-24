function fixture(id, objective, direction, values, adjusted, variable, uncertainty, context, extras = {}) {
  return { id, source: 'synthetic development fixture', businessContext: context, facts: {
    objective, direction, format: '', reference: 'Reference', zeroIsMeaningful: false,
    outcomes: ['Adverse', 'Reference', 'Favorable'].map((scenario, i) => ({
      scenario, original: values[i], ...(adjusted && { alternative: adjusted[i] }),
    })),
    decision: [{ variable, original: 10, ...(adjusted && { alternative: 8 }), format: '' }],
    alternative: adjusted ? { range: [Math.min(...adjusted), Math.max(...adjusted)] } : null,
    sensitivity: uncertainty ? { variable: uncertainty, range: [50, 150], inputFormat: '',
      spread: Math.max(...values) - Math.min(...values), crossings: [], flat: null } : null,
    ...extras,
  } };
}

const risk = (id, context) => fixture(id, 'Contribution', 'max', [60, 160, 340], [96, 144, 245],
  'Territories opened', 'Signed orders', context);

export const developmentFixtures = [
  fixture('market-upside', 'Contribution', 'max', [-35, 140, 690], [-13, 105, 280],
    'Markets opened', 'Signed distributors', 'A rival is expanding and early distributor access matters.'),
  risk('risk-protect', 'The board prioritizes preserving cash and has a low tolerance for commitments ahead of orders.'),
  risk('risk-capture', 'The board accepts measured downside for early market position if liquidity can withstand it.'),
  fixture('pricing', 'Contribution', 'max', [85, 140, 232], [68, 167, 281],
    'Unit price', 'Renewal rate', 'Retention in existing customer segments is important.'),
  fixture('supplier', 'Operating cost', 'min', [72, 98, 190], [87, 105, 146],
    'Order share with primary supplier', 'Delivery disruption', 'A backup supplier requires qualification.'),
  fixture('low', 'Operating cost', 'min', [99, 100, 101], null,
    'Reorder quantity', null, 'Purchasing has little time for additional analysis.'),
  fixture('no-strategy', 'Contribution', 'max', [84, 130, 208], null,
    'Service allocation', 'Repeat orders', ''),
  fixture('multiple', 'Contribution', 'max', [90, 145, 222], [105, 150, 190],
    'Service coverage', 'Retention', 'Operations also sees delivery delay as a concern.', {
      sensitivity: { variable: 'Retention', nextSpread: 128, spread: 132, range: [50, 150], inputFormat: '', crossings: [], flat: null },
    }),
  fixture('irreversible', 'Contribution', 'max', [-95, 155, 510], null,
    'Contract commitment', 'Utilization', 'The contract is indivisible and cannot be reversed after signing.'),
  fixture('all-better', 'Operating cost', 'min', [80, 114, 168], [72, 103, 143],
    'Batch size', 'Order volume', 'Customer lead time matters alongside cost.'),
  fixture('conflict', 'Contribution', 'max', [50, 142, 254], [93, 135, 195],
    'Coverage allocation', 'Demand', 'Finance wants to protect near-term profit while sales wants service reach.'),
  fixture('nonlinear', 'Contribution', 'max', [25, 125, 126], null,
    'Service hours', 'Booking volume', 'Additional staffing requires notice.', {
      sensitivity: { variable: 'Booking volume', spread: 101, range: [50, 150], inputFormat: '', crossings: [], flat: [112, 150] },
    }),
];
