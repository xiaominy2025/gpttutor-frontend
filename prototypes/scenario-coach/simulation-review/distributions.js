export const parameterFields = {
  triangular: [['minimum', 'Minimum'], ['mode', 'Most likely'], ['maximum', 'Maximum']],
  normal: [['mean', 'Mean'], ['standardDeviation', 'Standard deviation']],
};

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
  if (kind === 'triangular') {
    const { minimum, mode, maximum } = parameters;
    if (!(minimum < maximum) || mode < minimum || mode > maximum) {
      throw Error('Use minimum ≤ most likely ≤ maximum, with distinct endpoints.');
    }
    if (!Number.isFinite(maximum - minimum)) throw Error('The triangular range is too large.');
  } else if (!(parameters.standardDeviation > 0)) {
    throw Error('Standard deviation must be greater than zero.');
  }
  return { kind, parameters };
}
