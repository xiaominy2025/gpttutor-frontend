const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server'] });
  try {
    const page = await browser.newPage();
    await page.goto(process.env.SCENARIO_URL || 'http://127.0.0.1:4180/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    const sensitivity = process.env.SCENARIO_SENSITIVITY_FIXTURE
      ? JSON.parse((await readFile(process.env.SCENARIO_SENSITIVITY_FIXTURE, 'utf8')).replace(/^\uFEFF/, '')) : {};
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
      const samples = sensitivity[path === process.env.SCENARIO_REFERENCE_WORKBOOK ? 'original' : 'second'];
      if (samples) {
        await page.evaluate(async ({ bytes, samples }) => {
          const { readWorkbook } = await import('/workbook.js');
          const { discover } = await import('/discovery.js');
          const { proposedMapping } = await import('/proposed-decision.js');
          const { createAnalysis } = await import('/mapped-analysis.js');
          const { createWorkbookEngine } = await import('/workbook-engine.js');
          const { sensitivitySampler, staticSensitivity } = await import('/current-sensitivity.js');
          const sheets = readWorkbook(Uint8Array.from(bytes));
          const analysis = createAnalysis(createWorkbookEngine(sheets), sheets, proposedMapping(discover(sheets), sheets));
          const sampler = sensitivitySampler(analysis);
          const confirmed = staticSensitivity(analysis);
          for (const expected of samples) {
            const baseline = Object.fromEntries(sampler.variables.map(({ key }, i) => [key, expected.inputs[i]]));
            const variable = sampler.variables[expected.variable];
            const curve = expected.static ? confirmed.curves.find((item) => item.variable.key === variable.key)
              : sampler.sample(variable, baseline);
            const actual = curve.points.find(({ x }) => Math.abs(x - expected.x) < 1e-12)?.y;
            if (actual === undefined || Math.abs(actual - expected.y) > Math.max(1e-6, Math.abs(expected.y) * 1e-11)) {
              throw Error('Sensitivity at ' + expected.x + ': ' + actual + ' vs Excel ' + expected.y);
            }
          }
        }, { bytes, samples });
        process.stdout.write(result.sheet + ': ' + samples.length + ' Excel sensitivity samples passed\n');
      }
    }
  } finally { await browser.close(); }
}

check().catch((error) => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
