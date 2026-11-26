const threePoints = [['minimum', 'Minimum'], ['mode', 'Most likely'], ['maximum', 'Maximum']];
export const parameterFields = {
  triangular: threePoints,
  pert: threePoints,
  normal: [['mean', 'Mean'], ['standardDeviation', 'Standard deviation']],
  uniform: [['minimum', 'Minimum'], ['maximum', 'Maximum']],
};
export const distributionNames = { triangular:'Triangular', pert:'PERT', normal:'Normal', uniform:'Uniform' };

export function confirmDistribution(kind, draft) {
  if (!Object.hasOwn(parameterFields, kind)) throw Error('Choose a supported distribution.');
  const parameters = Object.fromEntries(parameterFields[kind].map(([name, label]) => {
    const text = draft[name];
    if (typeof text !== 'string' || !text.trim() || !Number.isFinite(Number(text))) {
      throw Error('Enter a finite number for ' + label.toLowerCase() + '.');
    }
    return [name, Number(text)];
  }));
  return validateDistribution({ kind, parameters });
}

export function validateDistribution({ kind, parameters }) {
  if (!Object.hasOwn(parameterFields, kind) || !parameters ||
      parameterFields[kind].some(([name]) => !Number.isFinite(parameters[name]))) {
    throw Error('Use a supported distribution with finite parameters.');
  }
  if (kind === 'normal') {
    if (!(parameters.standardDeviation > 0)) throw Error('Standard deviation must be greater than zero.');
  } else {
    const { minimum, mode, maximum } = parameters;
    if (!(minimum < maximum) || (kind !== 'uniform' && (mode < minimum || mode > maximum))) {
      throw Error(kind === 'uniform' ? 'Minimum must be less than maximum.' :
        'Use minimum ≤ most likely ≤ maximum, with distinct endpoints.');
    }
    if (!Number.isFinite(maximum - minimum)) throw Error('The distribution range is too large.');
  }
  return { kind, parameters };
}

export function resolvedDistribution(distribution, resolve) {
  const { kind, parameters, sources } = distribution;
  return validateDistribution({ kind, parameters: Object.fromEntries(parameterFields[kind].map(([key]) =>
    [key, sources?.[key] ? resolve(sources[key]) : parameters[key]])) });
}

export function displayParameter(value, units) {
  if (!Number.isFinite(value)) return '—';
  return units === 'percent'
    ? new Intl.NumberFormat('en-US', {style:'percent', maximumFractionDigits:10}).format(value)
    : String(value);
}

export function readParameter(text, units) {
  const match = text.trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*(%)?$/i);
  if (!match || (match[2] && units !== 'percent')) throw Error('Enter a number in workbook units.');
  const value = Number(match[1]) / (match[2] ? 100 : 1);
  if (!Number.isFinite(value)) throw Error('Enter a finite number.');
  return value;
}
