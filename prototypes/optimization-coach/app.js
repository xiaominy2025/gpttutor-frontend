import './style.css';
import { readWorkbook } from './workbook.js';
import { compileModel } from './model.js';
function solveModel(model) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./solver-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) reject(Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = () => {
      worker.terminate();
      reject(Error('The optimization solver could not start.'));
    };
    worker.postMessage(model);
  });
}

const byId = id => document.getElementById(id);
let sheets = [];
let activeReference;
let revision = 0;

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

function picker(parent, title) {
  const holder = document.createElement('div');
  holder.className = 'picker';
  parent.append(holder);
  const sheet = label(holder, title + ' worksheet', document.createElement('select'));
  options(sheet, sheets.map(({ name }) => [name, name]));
  const range = textField(holder, title + ' reference', 'A1 or B2:D2');
  range.addEventListener('focus', () => {
    activeReference = { sheet, range };
    byId('selection').textContent = 'Select a worksheet cell for ' + title.toLowerCase() + '.';
  });
  return () => ({ sheet: sheet.value, range: range.value });
}

function group(container) {
  const row = document.createElement('div');
  row.className = 'group';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = 'Remove';
  remove.onclick = () => { row.remove(); invalidate(); };
  row.append(remove);
  container.append(row);
  return row;
}

function variable() {
  const holder = group(byId('variables'));
  const selection = picker(holder, 'Decision');
  const type = label(holder, 'Type', document.createElement('select'));
  options(type, ['continuous', 'integer', 'binary'].map(name => [name, name]));
  const lower = textField(holder, 'Lower bound', '0');
  const upper = textField(holder, 'Upper bound', 'Unbounded');
  holder.read = () => ({
    ...selection(), type: type.value,
    lower: lower.value.trim() ? Number(lower.value) : 0,
    upper: upper.value.trim() ? Number(upper.value) : Infinity,
  });
}

function constraint() {
  const holder = group(byId('constraints'));
  const name = textField(holder, 'Name');
  const left = picker(holder, 'Left');
  const relation = label(holder, 'Relationship', document.createElement('select'));
  options(relation, [['<=', '≤'], ['>=', '≥'], ['=', '=']]);
  const fixed = textField(holder, 'Right constant');
  const right = picker(holder, 'Right');
  holder.read = () => ({
    name: name.value || left().range, left: left(), relation: relation.value,
    right: fixed.value.trim() ? Number(fixed.value) : right(),
  });
}

function invalidate() {
  revision++;
  byId('results').replaceChildren();
  byId('status').textContent = '';
}

function showGrid() {
  const tab = sheets.find(sheet => sheet.name === byId('worksheet').value);
  const table = document.createElement('table');
  const rows = new Map();
  for (const [address, item] of Object.entries(tab.cells)) {
    if (item.value === '' && !item.formula) continue;
    const rowNumber = Number(address.match(/\d+$/)[0]);
    if (!rows.has(rowNumber)) rows.set(rowNumber, table.insertRow());
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = address + ' ' + (item.value ?? '');
    button.title = item.formula ? '=' + item.formula : String(item.value ?? '');
    button.onclick = () => {
      if (!activeReference?.range.isConnected) return;
      activeReference.sheet.value = tab.name;
      activeReference.range.value = address;
      invalidate();
    };
    rows.get(rowNumber).insertCell().append(button);
  }
  byId('grid').replaceChildren(table);
}

function render(model, result) {
  const output = byId('results');
  const title = document.createElement('h2');
  title.textContent = 'Optimization result';
  const summary = document.createElement('p');
  summary.textContent = result.optimized
    ? 'Optimal objective ' + result.optimized.objective + ' (original ' + result.baseline.objective + ')'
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
    [item.sheet + '!' + item.cell, item.original, result.optimized.variables[index]]));
  makeTable(['Constraint', 'Status', 'Slack'], result.constraints.map(item =>
    [item.name + ' (' + item.left.cell + ')', item.status, item.slack]));
  if (!model.constraints.length) return;

  const explore = document.createElement('form');
  const heading = document.createElement('h3');
  heading.textContent = 'Explore constraints';
  explore.append(heading);
  const choice = label(explore, 'Constraint', document.createElement('select'));
  options(choice, model.constraints.map((item, index) => [
    String(index), item.name + ' · ' + item.left.sheet + '!' + item.left.cell,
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
        ? 'New objective ' + trial.optimized.objective + '. Change from the optimized baseline ' +
          (trial.optimized.objective - result.optimized.objective) + '.'
        : 'Solver status: ' + trial.status + ' (' + trial.solverStatus + ').';
      if (trial.optimized) {
        const details = document.createElement('ul');
        model.variables.forEach((item, i) => {
          const line = document.createElement('li');
          line.textContent = item.sheet + '!' + item.cell + ': ' + result.optimized.variables[i] + ' → ' +
            trial.optimized.variables[i];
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

let readObjective;
byId('file').onchange = async ({ target }) => {
  const file = target.files[0];
  if (!file) return;
  invalidate();
  const requested = revision;
  byId('workspace').hidden = true;
  try {
    if (file.size > 15_000_000) throw Error('Workbook exceeds the supported file size.');
    const loaded = readWorkbook(new Uint8Array(await file.arrayBuffer()));
    if (requested !== revision) return;
    sheets = loaded;
    if (!sheets.length) throw Error('No worksheets found.');
    activeReference = undefined;
    options(byId('worksheet'), sheets.map(({ name }) => [name, name]));
    for (const id of ['objective', 'variables', 'constraints']) byId(id).replaceChildren();
    readObjective = picker(byId('objective'), 'Objective');
    variable();
    showGrid();
    byId('workspace').hidden = false;
    byId('status').textContent = 'Workbook loaded. Configure the cells and constraints to solve.';
  } catch (error) {
    if (requested === revision) byId('status').textContent = error.message;
  }
};

byId('worksheet').onchange = showGrid;
byId('add-variable').onclick = () => { variable(); invalidate(); };
byId('add-constraint').onclick = () => { constraint(); invalidate(); };
byId('configuration').oninput = invalidate;
byId('configuration').onsubmit = async event => {
  event.preventDefault();
  invalidate();
  const requested = revision;
  try {
    const model = compileModel(sheets, {
      objective: readObjective(),
      direction: new FormData(event.currentTarget).get('direction'),
      variables: [...byId('variables').children].map(item => item.read()),
      constraints: [...byId('constraints').children].map(item => item.read()),
    });
    if (event.submitter?.value === 'validate') {
      byId('status').textContent = 'Validated ' + model.variables.length + ' decision cells and ' + model.constraints.length + ' constraints.';
      return;
    }
    byId('status').textContent = 'Optimizing…';
    const result = await solveModel(model);
    if (requested !== revision) return;
    byId('status').textContent = '';
    render(model, result);
  } catch (error) {
    if (requested === revision) byId('status').textContent = error.message;
  }
};
