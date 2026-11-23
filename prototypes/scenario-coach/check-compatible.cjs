const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    await page.goto(process.env.SCENARIO_URL || 'http://127.0.0.1:4180/');
    for (const [path, fixture, cells] of [
      [process.env.SCENARIO_REFERENCE_WORKBOOK, 'excel-reference.json', ['B8', 'B9', 'B10', 'B11', 'C43', 'D43']],
      [process.env.SCENARIO_SECOND_WORKBOOK, process.env.SCENARIO_SECOND_FIXTURE || 'excel-reference-second.json',
        [...(process.env.SCENARIO_SECOND_INPUTS?.split(',') || ['I9', 'I10', 'I11', 'I12']), 'C43', 'D43']],
    ]) {
      const bytes = [...await readFile(path)];
      const cases = JSON.parse((await readFile(fixture, 'utf8')).replace(/^\uFEFF/, ''));
      const result = await page.evaluate(async ({ bytes, cases, cells }) => {
        const { readWorkbook } = await import('/workbook.js');
        const { createWorkbookEngine } = await import('/workbook-engine.js');
        const sheets = readWorkbook(Uint8Array.from(bytes));
        const model = sheets.find((item) => cells.every((key) => Object.hasOwn(item.cells, key)));
        if (!model) throw Error('Reference workbook no longer matches the fixture input addresses.');
        const sheet = model.name;
        let checked = 0;
        for (const { inputs, values, edits, name } of cases) {
          const edited = edits ? sheets.map((item) => item.name !== sheet ? item : {
            ...item, cells: { ...item.cells, ...Object.fromEntries(Object.entries(edits).map(([key, value]) =>
              [key, typeof value === 'string' ? { formula: value } : { value }])) },
          }) : sheets;
          const engine = createWorkbookEngine(edited);
          const result = engine.run(cells.map((cell, i) => ({ sheet, cell, value: inputs[i] })));
          for (const [cell, expected] of Object.entries(values)) {
            const actual = result.get({ sheet, cell });
            const match = typeof expected === 'number' && typeof actual === 'number'
              ? Math.abs(expected - actual) <= Math.max(1e-8, 1e-12 * Math.max(Math.abs(expected), Math.abs(actual)))
              : expected === actual;
            if (!match) throw Error(name + ' ' + cell + ': ' + actual + ' vs Excel ' + expected);
            checked++;
          }
        }
        return { cases: cases.length, checked, sheet };
      }, { bytes, cases, cells });
      assert.equal(result.checked, result.cases * 45);
      process.stdout.write(result.sheet + ': ' + result.checked + ' Excel formula comparisons passed\n');
    }
  } finally { await browser.close(); }
}

check().catch((error) => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
