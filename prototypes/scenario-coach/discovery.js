const ref = /^[A-Z]{1,3}[1-9]\d{0,6}$/;
const uncertainty = /demand|growth|inflation|forecast|exchange rate|interest rate|market|yield|uncertain|commodity|assumption/i;
const decision = /additional |order quantity|production plan|machine|capacity expansion|investment level|decision|allocation|batch size/i;
const outcome = /net present value|\bnpv\b|\bprofit\b|margin|revenue|total cost|cash flow|economic value|\broi\b/i;
const priority = /net present value|\bnpv\b|total profit|net profit|operating profit|contribution margin/i;
const caseLabel = /likely|worst|best|base|upside|downside|optimistic|pessimistic|recession|strong economy|scenario/i;
const shortLabel = (value) => typeof value === 'string' && value.trim().length > 1 && value.trim().length < 100 ? value.trim() : '';
const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
const labelsBySheet = new WeakMap();

function parts(address) {
  const [, col, row] = address.match(/^([A-Z]+)(\d+)$/);
  return [col, Number(row)];
}

function describe(sheet, address) {
  const [col, row] = parts(address);
  if (!labelsBySheet.has(sheet)) {
    const rows = new Map();
    for (const [key, cell] of Object.entries(sheet.cells)) if (ref.test(key) && !cell.formula && shortLabel(cell.value)) {
      const [column, line] = parts(key);
      if (!rows.has(line)) rows.set(line, []);
      rows.get(line).push([column, cell.value.trim()]);
    }
    labelsBySheet.set(sheet, rows);
  }
  const names = (sheet.names ?? []).filter(({ target }) => {
    const binding = target.trim().replace(/^=/, '').replaceAll('$', '');
    const split = binding.lastIndexOf('!');
    const tab = binding.slice(0, split).replace(/^'|'$/g, '').replaceAll("''", "'");
    return binding.slice(split + 1).toUpperCase() === address && (split < 0 || tab === sheet.name);
  }).map(({ name }) => name);
  const left = (labelsBySheet.get(sheet).get(row) ?? []).filter(([c]) =>
    c.length < col.length || (c.length === col.length && c < col)).at(-1);
  const aboveCell = [row - 1, row - 2].map((line) => col + line).find((key) => shortLabel(sheet.cells[key]?.value));
  const above = aboveCell && shortLabel(sheet.cells[aboveCell]?.value);
  return { label: left?.[1] || above || names[0] || address,
    labelCell: left ? left[0] + row : aboveCell,
    nearby: [left?.[1], above, ...names].filter(Boolean).join(' '), names };
}

function references(formula) {
  return [...formula.replace(/"(?:[^"]|"")*"/g, '').matchAll(/(?<![\w.])(?:(?:'((?:[^']|'')+)'|([A-Za-z_][\w.]*))!)?(\$?[A-Z]{1,3}\$?\d+)(?![\w.(])(?::(\$?[A-Z]{1,3}\$?\d+))?/gi)]
    .map(([, quoted, plain, first, last]) => ({ sheet: quoted?.replaceAll("''", "'") ?? plain,
      first: first.replaceAll('$', '').toUpperCase(), last: last?.replaceAll('$', '').toUpperCase() }));
}

export function dependencyCounts(sheets, model) {
  const counts = new Map();
  const mark = (address) => {
    if (Object.hasOwn(model.cells, address)) counts.set(address, (counts.get(address) ?? 0) + 1);
  };
  for (const sheet of sheets) for (const { formula } of Object.values(sheet.cells)) if (formula) {
    const seen = new Set();
    for (const target of references(formula)) {
      if ((target.sheet ?? sheet.name).toLowerCase() !== model.name.toLowerCase()) continue;
      seen.add(target.first);
      if (!target.last || !ref.test(target.first) || !ref.test(target.last)) continue;
      const [firstCol, firstRow] = parts(target.first), [lastCol, lastRow] = parts(target.last);
      if (firstCol === lastCol && lastRow - firstRow <= 500) {
        for (let row = firstRow + 1; row <= lastRow; row++) seen.add(firstCol + row);
      } else seen.add(target.last);
    }
    const identifiers = new Set(formula.replace(/"(?:[^"]|"")*"/g, '')
      .match(/[A-Z_][A-Z0-9_.]*/gi)?.map((item) => item.toUpperCase()));
    for (const { name, target, scope } of sheet.names ?? []) {
      if (!identifiers.has(name.toUpperCase())) continue;
      const literal = target.trim().replace(/^=/, '').replaceAll('$', '');
      const split = literal.lastIndexOf('!');
      const tab = literal.slice(0, split).replace(/^'|'$/g, '').replaceAll("''", "'");
      const address = literal.slice(split + 1).toUpperCase();
      if (ref.test(address) && (split >= 0 ? tab === model.name : scope !== null && sheet === model)) seen.add(address);
    }
    for (const address of seen) mark(address);
  }
  return counts;
}

function tableScenarios(sheets, model, inputs) {
  const results = [];
  for (const sheet of sheets) {
    const hits = new Map();
    const relevant = new Map();
    for (const [address, item] of Object.entries(sheet.cells)) if (typeof item.value === 'string' && ref.test(address)) {
      const list = relevant.get(normalize(item.value)) ?? [];
      list.push(address);
      relevant.set(normalize(item.value), list);
    }
    for (const [address, item] of Object.entries(sheet.cells)) {
      if (!shortLabel(item.value) || item.formula || !caseLabel.test(item.value)) continue;
      const [col, row] = parts(address);
      const values = {}, valueCells = {};
      for (const input of inputs) {
        const matches = [...(relevant.get(normalize(input.label)) ?? []),
          ...(sheet.name === model.name ? [] : relevant.get(normalize(input.cell)) ?? [])];
        const match = matches.find((key) => {
          const [labelCol, labelRow] = parts(key);
          const left = labelCol.length < col.length || (labelCol.length === col.length && labelCol < col);
          return left && labelRow > row && labelRow - row <= 15;
        });
        const val = match && sheet.cells[col + parts(match)[1]];
        if (val && !val.formula && Number.isFinite(val.value)) {
          values[input.cell] = val.value;
          valueCells[input.cell] = { sheet: sheet.name, cell: col + parts(match)[1] };
        }
      }
      if (Object.keys(values).length >= Math.min(2, inputs.length) && inputs.length) {
        const name = item.value.trim();
        hits.set(normalize(name), { name, values, valueCells, nameCell: { sheet: sheet.name, cell: address },
          reason: 'Values aligned with labeled assumption rows in ' + sheet.name + '.', source: sheet.name + '!' + address });
      }
    }
    results.push(...hits.values());
  }
  return results;
}

export function discover(sheets) {
  const ranked = sheets.map((sheet) => {
    const cells = Object.values(sheet.cells);
    return { sheet, score: cells.filter((cell) => cell.formula && Number.isFinite(cell.value)).length
      + (sheet.scenarios?.length ?? 0) * 8 };
  }).sort((a, b) => b.score - a.score);
  const model = ranked[0]?.sheet;
  if (!model || !ranked[0].score) throw Error('No worksheet with calculated numerical outputs was found.');
  const counts = dependencyCounts(sheets, model);
  const manager = (model.scenarios ?? []).filter((scenario) => scenario.name);
  const changing = new Set(manager.flatMap((scenario) => Object.keys(scenario.values)));
  const variables = [], decisions = [];
  const candidates = Object.entries(model.cells).filter(([key, cell]) => ref.test(key) && !cell.formula &&
    Number.isFinite(cell.value) && (counts.has(key) || changing.has(key)));
  for (const [cell, item] of candidates) {
    const { label, labelCell, nearby, names } = describe(model, cell);
    const businessText = nearby.replace(/[_-]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
    const format = item.format?.includes('%') ? ' Percentage format.' : '';
    const named = names.length ? ' Named range: ' + names.join(', ') + '.' : '';
    if (changing.has(cell) || uncertainty.test(businessText) && (format || /growth|forecast|assumption|uncertain/i.test(businessText))) {
      variables.push({ cell, label, labelCell, value: item.value, score: changing.has(cell) ? 100 : counts.get(cell) ?? 0,
        reason: (changing.has(cell) ? 'Excel Scenario Manager changes this cell.' : 'An assumption label and formula references identify this input.') + format + named });
    } else if (decision.test(businessText)) {
      decisions.push({ cell, label, labelCell, value: item.value, score: (/additional |order quantity|decision|allocation/i.test(businessText) ? 20 : 0) + (counts.get(cell) ?? 0),
        reason: 'A decision-related label identifies this numeric input, which formulas reference.' + named });
    }
  }
  variables.sort((a, b) => b.score - a.score);
  decisions.sort((a, b) => b.score - a.score);
  const explicit = decisions.filter(({ score }) => score >= 20);
  const chosen = (explicit.length ? explicit : decisions).slice(0, 6);
  const columns = [...new Set(chosen.map(({ cell }) => parts(cell)[0]))];
  const outputRows = new Map();
  for (const [cell, item] of Object.entries(model.cells)) {
    if (!item.formula || !Number.isFinite(item.value)) continue;
    const { label, labelCell, nearby } = describe(model, cell);
    if (!outcome.test(label) && !outcome.test(nearby)) continue;
    const [col, row] = parts(cell);
    if (!outputRows.has(row)) outputRows.set(row, []);
    outputRows.get(row).push({ cell, col, label, labelCell, format: item.format, terminal: !counts.has(cell) });
  }
  const outputs = [...outputRows.values()].map((row) => {
    const aligned = row.filter((item) => columns.includes(item.col));
    const selected = aligned.length ? aligned : row;
    const first = selected[0];
    const paired = selected.length > 1;
    return { cells: selected.map(({ cell }) => cell), label: first.label, labelCell: first.labelCell,
      score: (priority.test(first.label) ? 100 : 0) + (paired ? 25 : 0) + (selected.every((item) => item.terminal) ? 10 : 0),
      reason: 'Calculated economic output' + (paired ? ' aligned across comparison columns.' : ' identified by its label.')
        + (first.format?.includes('%') ? ' Percentage format.' : /[$€£¥]/.test(first.format) ? ' Currency format.' : '') };
  }).sort((a, b) => b.score - a.score);
  const inputs = variables.slice(0, 12);
  const table = tableScenarios(sheets, model, inputs);
  const scenarios = manager.map((item) => {
    const sameValues = (candidate) => inputs.every(({ cell }) =>
      Number.isFinite(candidate.values[cell]) && candidate.values[cell] === item.values[cell]);
    const matching = table.find((candidate) => sameValues(candidate) && normalize(candidate.name) === normalize(item.name)) ??
      table.find(sameValues);
    return { ...item, nameCell: matching?.nameCell, valueCells: matching?.valueCells,
      reason: 'Workbook Scenario Manager provides these changing-cell values.' };
  });
  const seen = new Set(scenarios.map(({ name }) => normalize(name)));
  for (const item of table) {
    const name = normalize(item.name);
    const duplicate = scenarios.some((scenario) =>
      inputs.every(({ cell }) => Number.isFinite(item.values[cell]) && item.values[cell] === scenario.values[cell]));
    if (seen.has(name) || duplicate || manager.length) continue;
    scenarios.push(item);
    seen.add(name);
  }
  const preferredSecondary = outputs.slice(1).filter((item) => item.cells.length === outputs[0]?.cells.length);
  return { sheet: model.name, variables: inputs, decisions: chosen, objective: outputs.slice(0, 1),
    secondary: preferredSecondary.slice(0, 3), scenarios: scenarios.slice(0, 20), outputs };
}
