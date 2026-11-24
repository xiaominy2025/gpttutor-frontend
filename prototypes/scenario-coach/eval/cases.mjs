const scenarios = ['Soft market', 'Planning case', 'Strong market'];

function fixture(id, split, spec) {
  const { objective, direction = 'max', variable, original, alternate, outcomes, comparison, context = '',
    uncertainty, other, probe, expected, avoid, names = scenarios } = spec;
  const low = Math.min(...outcomes), high = Math.max(...outcomes);
  const range = comparison ? [Math.min(...comparison), Math.max(...comparison)] : null;
  const reference = outcomes[1];
  return { id, split, source: 'synthetic analytical fixture', expected, avoid, businessContext: context, facts: {
    objective, direction, format: '$0', reference: names[1], zeroIsMeaningful: objective === 'Incremental profit',
    outcomes: outcomes.map((original, index) => ({ scenario: names[index], original,
      ...(comparison && { alternative: comparison[index] }) })),
    decision: [{ variable, original, format: '', ...(comparison && { alternative: alternate }) }],
    sensitivity: uncertainty ? { variable: uncertainty, inputFormat: '0.0%', range: [.02, .08],
      spread: high - low, ...(other && { nextSpread: other, dominant: high - low >= other * 2 }), crossings: [], flat: null } : null,
    exposure: { downside: direction === 'max' ? reference - low : high - reference,
      upside: direction === 'max' ? high - reference : reference - low },
    alternative: range ? { range } : null,
    exploration: probe ? { variable, original, alternative: probe[0], format: '',
      improvement: probe[1] - low, bestChange: probe[2] - high, testedWorst: probe[1], testedBest: probe[2] } : null,
  } };
}

export const cases = [
  fixture('capacity-asymmetric', 'development', {
    objective: 'Incremental profit', variable: 'Additional machines', original: 4, outcomes: [-1200000, 800000, 900000],
    uncertainty: 'Demand growth', other: 260000, probe: [2, 0, 550000],
    context: 'The company wants to build capacity progressively while protecting profitability.',
    expected: 'Translate strategy into the pace and conditions for a commitment. Weigh downside and limited incremental upside. Distinguish the screened two-machine option from a manual decision.',
    avoid: 'Assumed phased procurement or an automatic demand threshold.',
  }),
  fixture('capacity-upside', 'development', {
    objective: 'Incremental profit', variable: 'Added lines', original: 2, outcomes: [-150000, 350000, 2600000],
    uncertainty: 'Contract demand', comparison: [-300000, 300000, 3450000], alternate: 3,
    expected: 'Recognize the opportunity cost of excessive caution and check demand commitments before scale is increased.',
    avoid: 'Treating the lower-risk option as inherently preferable or assuming a risk appetite.',
  }),
  fixture('cash-constrained', 'development', {
    objective: 'Incremental profit', variable: 'Additional machines', original: 4, outcomes: [-1200000, 800000, 900000],
    uncertainty: 'Demand growth', other: 260000, probe: [2, 0, 550000],
    context: 'Cash reserves are limited and a refinancing decision is due next quarter.',
    expected: 'Make liquidity and financing terms a test for capacity pace while recognizing foregone growth.',
    avoid: 'Treating profit as cash flow or inventing financing limits.',
  }),
  fixture('growth-priority', 'development', {
    objective: 'Incremental profit', variable: 'Additional machines', original: 4, outcomes: [-1200000, 800000, 900000],
    uncertainty: 'Demand growth', other: 260000, probe: [2, 0, 550000],
    context: 'Management prioritizes customer retention and responsiveness in a fast-growing segment.',
    expected: 'Weigh the risk of insufficient capacity and delayed response against downside. Identify customer commitments as an input to review.',
    avoid: 'Restating the supplied growth objective or presuming financing capacity.',
  }),
  fixture('product-pricing', 'development', {
    objective: 'Contribution', variable: 'Unit price', original: 48.5, outcomes: [280000, 340000, 420000],
    comparison: [290000, 365000, 475000], alternate: 51, uncertainty: 'Retention',
    context: 'The product competes on service and renewals drive lifetime value.',
    expected: 'Recognize the evaluated alternative improvement and examine retention and market position before price rollout.',
    avoid: 'Universal price optimality or inventing an elasticity.',
  }),
  fixture('operating-cost', 'development', {
    objective: 'Operating cost', direction: 'min', variable: 'Scheduled hours', original: 100, outcomes: [2800, 3200, 6200],
    comparison: [3900, 4050, 4800], alternate: 140, uncertainty: 'Ticket volume',
    names: ['Quiet', 'Typical', 'Surge'], context: 'Coverage schedules can change weekly. Service interruptions also matter.',
    expected: 'Distinguish surge expense protection from extra ordinary-period cost. Tie schedule review to service signals.',
    avoid: 'Calling reduced cost proof of better service or recommending capital investment.',
  }),
  fixture('no-strategy', 'holdout', {
    objective: 'Contribution margin', variable: 'Service allocation', original: .35, outcomes: [120000, 270000, 450000],
    uncertainty: 'Customer retention',
    expected: 'Condition the management priorities rather than invent them. Offer a specific review of allocation and actual retention.',
    avoid: 'Inventing strategy or customer contract terms.',
  }),
  fixture('low-sensitivity', 'holdout', {
    objective: 'Operating cost', direction: 'min', variable: 'Reorder quantity', original: 200, outcomes: [99500, 100000, 100400],
    context: 'Management wants to avoid administrative work unless there is a clear operational benefit.',
    expected: 'Recommend proportionate information effort and preserve capacity to act if conditions leave the limited modeled range.',
    avoid: 'Demanding a major hedging or de-risking program.',
  }),
  fixture('risk-and-return', 'holdout', {
    objective: 'Incremental profit', variable: 'Distribution territories', original: 6, outcomes: [-420000, 210000, 750000],
    comparison: [-90000, 170000, 440000], alternate: 4, uncertainty: 'Repeat demand',
    expected: 'Explain downside protection versus foregone upside, then identify a practical sign for reviewing the rollout.',
    avoid: 'Treating the conservative case as automatically superior.',
  }),
  fixture('improves-every-case', 'holdout', {
    objective: 'Processing cost', direction: 'min', variable: 'Batch size', original: 80, outcomes: [55000, 70000, 101000],
    comparison: [53000, 61000, 91000], alternate: 96, uncertainty: 'Order volume',
    expected: 'Recognize lower cost in every evaluated case and verify lead times or storage before adoption.',
    avoid: 'Claiming global optimality, measured service outcomes or certainty outside the cases.',
  }),
  fixture('multiple-uncertainties', 'holdout', {
    objective: 'Contribution', variable: 'Return-window days', original: 30, outcomes: [130000, 190000, 240000],
    uncertainty: 'Return rate', other: 108000, context: 'Finance and customer experience teams disagree over the priority.',
    expected: 'Explain why return rate and the nearly equal runner-up both matter. Request targeted information to resolve competing priorities.',
    avoid: 'Claiming one uncertainty dominates or naming an unidentified runner-up.',
  }),
  fixture('indivisible-contract', 'holdout', {
    objective: 'Incremental profit', variable: 'Contract commitment', original: 1, outcomes: [-750000, 300000, 1000000],
    uncertainty: 'Utilization', context: 'This is an indivisible multi-year contract. Partial commitment is unavailable.',
    expected: 'Focus on due diligence, timing before signing, and explicit review conditions. Weigh the cost of delaying a valuable opportunity.',
    avoid: 'Proposing a phased contract or pretending partial commitment is feasible.',
  }),
];
