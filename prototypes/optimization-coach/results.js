import { formatExcelValue } from './scenario-ui/excel-display.js';
import { solveModel } from './solve-browser.js';

function options(select, pairs) {
  select.replaceChildren(...pairs.map(([value, text]) => new Option(text, value)));
}

function label(parent, text, field) {
  const wrapper = document.createElement('label');
  wrapper.append(text + ' ', field);
  parent.append(wrapper);
  return field;
}

function textField(parent, text, placeholder = '') {
  const input = document.createElement('input');
  input.placeholder = placeholder;
  return label(parent, text, input);
}

export function renderResults(output, model, result, primary) {
  const fmt = (value, digits = 4) => formatExcelValue(value, '#,##0' + (digits ? '.' + '#'.repeat(digits) : ''));
  const address = item => item.sheet === primary ? item.cell : item.sheet + '!' + item.cell;
  const constraint = item => item.name ? item.name + ' · ' + address(item.left) : address(item.left);
  const title = document.createElement('h2');
  title.textContent = 'Optimization result';
  const summary = document.createElement('p');
  summary.textContent = result.optimized
    ? 'Optimal objective ' + fmt(result.optimized.objective) + ' (original ' + fmt(result.baseline.objective) + ')'
    : 'Solver status: ' + result.status + ' (' + result.solverStatus + ')';
  output.replaceChildren(title, summary);
  if (!result.optimized) return;
  const makeTable = (headings, rows) => {
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    for (const heading of headings) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = heading;
      header.append(cell);
    }
    const body = table.createTBody();
    for (const values of rows) {
      const row = body.insertRow();
      for (const value of values) row.insertCell().textContent = value;
    }
    output.append(table);
  };
  makeTable(['Decision', 'Original', 'Optimized'], model.variables.map((item, index) =>
    [address(item), fmt(item.original), fmt(result.optimized.variables[index], item.type === 'continuous' ? 4 : 0)]));
  makeTable(['Constraint', 'Status', 'Slack'], result.constraints.map(item =>
    [constraint(item), item.status, fmt(item.slack)]));
  if (!model.constraints.length) return;

  const explore = document.createElement('form');
  const heading = document.createElement('h3');
  heading.textContent = 'Explore constraints';
  explore.append(heading);
  const choice = label(explore, 'Constraint', document.createElement('select'));
  options(choice, model.constraints.map((item, index) => [
    String(index), constraint(item),
  ]));
  const change = textField(explore, 'Change to right-hand side', 'e.g. 10 or -10');
  const run = document.createElement('button');
  run.textContent = 'Re-optimize';
  const outcome = document.createElement('p');
  outcome.setAttribute('aria-live', 'polite');
  explore.append(run, outcome);
  output.append(explore);
  explore.onsubmit = async event => {
    event.preventDefault();
    const delta = Number(change.value);
    if (!change.value.trim() || !Number.isFinite(delta)) {
      outcome.textContent = 'Enter a finite change to the constraint limit.';
      return;
    }
    const index = Number(choice.value);
    const modified = {
      ...model,
      constraints: model.constraints.map((item, i) =>
        i === index ? { ...item, form: { ...item.form, value: item.form.value - delta } } : item),
    };
    run.disabled = true;
    outcome.textContent = 'Optimizing…';
    try {
      const trial = await solveModel(modified);
      outcome.textContent = trial.optimized
        ? 'New objective ' + fmt(trial.optimized.objective) + '. Change from the optimized baseline ' +
          fmt(trial.optimized.objective - result.optimized.objective) + '.'
        : 'Solver status: ' + trial.status + ' (' + trial.solverStatus + ').';
      if (trial.optimized) {
        const details = document.createElement('ul');
        model.variables.forEach((item, i) => {
          const line = document.createElement('li');
          line.textContent = address(item) + ': ' + fmt(result.optimized.variables[i]) + ' → ' +
            fmt(trial.optimized.variables[i], item.type === 'continuous' ? 4 : 0);
          details.append(line);
        });
        outcome.after(details);
        outcome.nextElementSibling?.nextElementSibling?.remove();
      } else outcome.nextElementSibling?.remove();
    } catch (error) {
      outcome.textContent = error.message;
      outcome.nextElementSibling?.remove();
    } finally {
      run.disabled = false;
    }
  };
}
