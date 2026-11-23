import { initialSettings, outputs, validateSettings, variables } from './model.js';

// Engine compatibility is checked only after layout-independent discovery.
export function confirmDiscoveredSetup(draft, sheet) {
  const baseline = { ...initialSettings.scenarios[0] };
  delete baseline.name;
  if (!draft.variables.length || draft.variables.some(({ cell }) => !Object.hasOwn(variables, cell))) {
    throw Error('Select at least one validated uncertainty input for this calculation engine.');
  }
  if (draft.decisions.length !== 2 || !['C43', 'D43'].every((cell) => draft.decisions.some((item) => item.cell === cell))) {
    throw Error('This calculation engine requires its two validated decision slots.');
  }
  const pairedRow = (item) => {
    const row = item.cells[0]?.slice(1);
    if (!Object.hasOwn(outputs, row) || item.cells.length !== 2 ||
      !['C', 'D'].every((column) => item.cells.includes(column + row))) {
      throw Error('Each configured output needs both validated comparison cells on the same row.');
    }
    return row;
  };
  if (draft.objective.length !== 1) throw Error('Select one primary economic objective.');
  const settings = {
    ...initialSettings,
    alternatives: Object.fromEntries(draft.decisions.map(({ cell, value }) => [cell, value])),
    scenarios: draft.scenarios.map(({ name, values }) => ({ ...baseline, name,
      ...Object.fromEntries(draft.variables.map(({ cell }) => [cell, values[cell]])) })),
    objective: pairedRow(draft.objective[0]),
    secondary: draft.secondary.map(pairedRow),
    direction: /cost|expense/i.test(draft.objective[0].label) ? 'min' : 'max',
    confirmedSetup: { sheet, variables: draft.variables.map(({ cell, label }) => ({ cell, label })),
      labels: {
        decisions: Object.fromEntries(draft.decisions.map(({ cell, label }) => [cell, label])),
        objective: draft.objective[0].label, secondary: draft.secondary.map(({ label }) => label),
      } },
  };
  validateSettings(settings);
  return settings;
}

export function reviewConfirmedSetup(settings, sheet) {
  const reason = 'Previously confirmed.';
  const paired = (row, label) => ({ cells: ['C' + row, 'D' + row], label: label ?? outputs[row], reason });
  return { sheet,
    variables: (settings.confirmedSetup?.variables ?? Object.entries(variables).map(([cell, label]) => ({ cell, label })))
      .map((item) => ({ ...item, value: settings.scenarios[settings.reference][item.cell], reason })),
    decisions: Object.entries(settings.alternatives).map(([cell, value]) =>
      ({ cell, value, label: settings.confirmedSetup?.labels?.decisions?.[cell] ?? cell, reason })),
    objective: [paired(settings.objective, settings.confirmedSetup?.labels?.objective)],
    secondary: settings.secondary.map((row) => paired(row)),
    scenarios: settings.scenarios.map(({ name, ...values }) => ({ name, values, reason })),
  };
}
