export const defaultSimulationRuns = '1000';
export const independenceStatement = 'Uncertain variables are assumed independent.';
export const independenceTooltip = 'Relationships between uncertain variables are not modeled. Material dependencies can be incorporated directly into the economic model.';

export function simulationRuns(text) {
  const count = Number(text);
  if (!/^\d+$/.test(text.trim()) || !Number.isSafeInteger(count) || count < 2 || count > 20_000) {
    throw Error('Enter 2 to 20,000 simulation runs.');
  }
  return count;
}
