export function simulationWorksheets(evidence, assumptions, outputRef, decisionRef, analysis, comparison) {
  const cell = (value, ref) => value === null || value === undefined ? undefined : { value, ref };
  return [
    ['Simulation Results', [
      ['Economic outcome', evidence.output], ['Decision input', evidence.decision ?? 'Workbook reference'],
      ['Objective direction', evidence.direction === 'min' ? 'At most' : 'At least'],
      ['Target', cell(evidence.target, outputRef)], ['Central coverage (%)', evidence.coverage],
      ['Simulation runs', evidence.draws], ['Random seed', evidence.seed], ['Sampling algorithm', evidence.algorithm],
      ['Inputs sampled independently', 'Yes'], ['Matched draws across alternatives', evidence.matchedDraws ? 'Yes' : 'No'],
      [], ['Decision value', 'Expected outcome', 'Lower percentile', 'Upper percentile', 'Target probability (0–1)'],
      ...evidence.alternatives.map(({value,mean,low,high,probability}) =>
        [cell(value,decisionRef),cell(mean,outputRef),cell(low,outputRef),cell(high,outputRef),probability ?? undefined]),
      ...(analysis ? [[], ['Displayed analysis', analysis.mode], ...(analysis.below === undefined ? [] : [
        ['Below target (0–1)', analysis.below], ['At or above target (0–1)', analysis.atOrAbove],
      ])] : []),
    ]],
    ...(comparison ? [['Decision Comparisons', [
      ['Central coverage (%)',comparison.coverage], ['Original',cell(comparison.original,decisionRef)], ['Selected',cell(comparison.selected,decisionRef)],
      ['Decision value','Expected outcome','Lower percentile','Upper percentile'],
      ...comparison.rows.map(({value,mean,low,high})=>[cell(value,decisionRef),cell(mean,outputRef),cell(low,outputRef),cell(high,outputRef)]),
    ]]] : []),
    ['Simulation Assumptions', [
      ['Input', 'Worksheet', 'Cell', 'Distribution', 'Minimum (workbook units)', 'Most likely', 'Maximum', 'Mean', 'Standard deviation', 'Units', 'Parameter source cells'],
      ...assumptions.map(({ label, input, distributionName, distribution: { kind, parameters:p, units, sources } }) =>
        [label, input.sheet, input.cell, distributionName ?? kind, ...['minimum','mode','maximum','mean','standardDeviation'].map(key => p[key]),
          units ?? 'workbook units', Object.entries(sources ?? {}).map(([key,ref]) => key + ': ' + ref.sheet + '!' + ref.cell).join(' · ')]),
    ]],
    ['Simulation Sensitivity', [
      ['Displayed decision', cell(evidence.alternatives[evidence.selected].value,decisionRef)],
      ['Method', 'Signed Spearman monotonic association'],
      ['Variable', 'Rank correlation'],
      ...evidence.sensitivity.map(({label,rho}) => [label,rho ?? 'Undefined']),
    ]],
  ];
}
