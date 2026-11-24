const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { zipSync, strToU8 } = require('fflate');

function discoveryFixture() {
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const cell = (address, value) => '<c r="' + address + '" t="inlineStr"><is><t>' + value + '</t></is></c>';
  const numeric = (address, value, formula = '') => '<c r="' + address + '">' +
    (formula ? '<f>' + formula + '</f>' : '') + '<v>' + value + '</v></c>';
  const worksheet = (rows) => '<worksheet xmlns="' + main + '"><sheetData>' +
    rows.map(([id, ...values]) => '<row r="' + id + '">' + values.join('') + '</row>').join('') + '</sheetData></worksheet>';
  const parts = {
    'xl/workbook.xml': '<workbook xmlns="' + main + '" xmlns:r="' + office + '"><sheets>' +
      '<sheet r:id="rId1" name="Warehouse estimate" sheetId="1"/><sheet r:id="rId2" name="Assumption cases" sheetId="2"/>' +
      '</sheets><definedNames><definedName name="Demand_Growth">\'Warehouse estimate\'!$F$12</definedName></definedNames></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="' + pkg + '">' +
      '<Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': worksheet([
      [12, cell('E12', 'Demand growth'), numeric('F12', .08)],
      [16, cell('E16', 'Order quantity'), numeric('F16', 200), numeric('H16', 400)],
      [28, cell('E28', 'Total profit'), numeric('F28', 216, 'F16*(1+Demand_Growth)'), numeric('H28', 432, 'H16*(1+Demand_Growth)')],
    ]),
    'xl/worksheets/sheet2.xml': worksheet([
      [4, cell('E4', 'Baseline'), cell('G4', 'Downside')],
      [5, cell('D5', 'Demand growth'), numeric('E5', .08), numeric('G5', -.05)],
    ]),
  };
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(parts).map(([name, contents]) => [name, strToU8(contents)]))));
}

async function check() {
  const workbook = process.env.SCENARIO_REFERENCE_WORKBOOK;
  assert.ok(workbook, 'Set SCENARIO_REFERENCE_WORKBOOK to the original workbook path.');
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server'] });
  const errors = [];
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 920 }, acceptDownloads: true });
      page.on('pageerror', (error) => errors.push(error.message));
      const url = new URL(process.env.SCENARIO_URL || 'http://127.0.0.1:4173/');
      url.searchParams.set('legacy', '1');
      await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
      const menu = page.getByLabel('Account: Session unavailable');
      await menu.focus();
      await page.keyboard.press('Enter');
      await page.getByText('Account services are unavailable').waitFor();
      await page.keyboard.press('Escape');
      assert.ok(await menu.evaluate((element) => document.activeElement === element && !element.parentElement.open));
      assert.equal(await page.getByRole('button', { name: 'New Project' }).evaluate((element) => element.offsetWidth), 44);

      const upload = page.getByLabel('Excel economic model');
      await upload.setInputFiles(workbook);
      await page.getByRole('heading', { name: 'Review Suggested Setup' }).waitFor();
      assert.ok(await page.getByRole('button', { name: 'Results', exact: true }).isDisabled());
      assert.equal(await page.getByRole('heading', { name: /Live exploration/ }).count(), 0);
      await page.getByRole('button', { name: 'Use Suggested Setup' }).click();
      await page.getByText('Setup confirmed', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Edit mappings' }).click();
      await page.getByRole('button', { name: 'Cancel mapping edits' }).click();
      await page.getByText(/User-confirmed mappings/).waitFor();
      const worksheet = page.getByLabel('Worksheet', { exact: true });
      assert.equal(await worksheet.locator('option').count(), 5);
      await worksheet.selectOption('Scenario Summary');
      await page.getByText('Original worksheet snapshot', { exact: false }).waitFor();
      await worksheet.selectOption('Capital planning economic model');
      await page.getByRole('button', { name: /^D35 / }).click();
      assert.equal(await page.getByLabel('D35 · Formula / value').inputValue(), '=C35*(1+$B11)');
      if (process.env.SCENARIO_SCREENSHOTS) await page.screenshot({ path: join(process.env.SCENARIO_SCREENSHOTS, `scenario-model-${width}.png`) });
      await page.getByRole('button', { name: /^C39 / }).click();
      await page.getByRole('button', { name: /Use Operating profit as objective/ }).click();

      const results = page.getByRole('button', { name: 'Results', exact: true });
      await results.click();
      await page.getByRole('cell', { name: '17,054,400', exact: true }).waitFor();
      await page.getByLabel('Comparison variable').selectOption('B8');
      await page.getByLabel('Sensitivity variable').selectOption('B11');
      await page.getByText(/Verified preference crossovers: 4%/).waitFor();
      if (process.env.SCENARIO_SCREENSHOTS) await page.screenshot({ path: join(process.env.SCENARIO_SCREENSHOTS, `scenario-results-${width}.png`), fullPage: true });
      const trial = page.getByRole('slider', { name: 'Demand change exploration' });
      await trial.focus();
      await page.keyboard.press('Home');
      assert.equal(Number(await trial.inputValue()), .02);
      const exact = page.getByLabel('Demand change trial value');
      await exact.fill('4.125');
      await exact.press('Enter');
      assert.equal(Number(await trial.inputValue()), .04125);
      await page.getByLabel('Load exploration starting point').selectOption('2');
      assert.equal(Number(await trial.inputValue()), .08);
      const machineTrial = page.getByRole('slider', { name: 'Explore C machine count' });
      await machineTrial.focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await machineTrial.inputValue(), '5');
      assert.equal(await page.getByLabel('C43 · Defined additional machines').inputValue(), '4');
      await page.getByRole('button', { name: 'Generate mock management narrative' }).click();
      await page.getByRole('heading', { name: 'Human Judgment' }).waitFor();

      await page.getByRole('button', { name: 'Add scenario' }).click();
      await page.locator('.scenario-item summary').filter({ hasText: 'Scenario 4' }).click();
      await page.locator('.scenario-item').last().getByLabel('Sales demand growth (%)', { exact: true }).fill('-8');
      await page.getByLabel('C43 · Defined additional machines').fill('6');
      await page.getByLabel('D43 · Defined additional machines').fill('2');
      await page.getByRole('rowheader', { name: 'Scenario 4', exact: true }).first().waitFor();
      assert.equal(await page.getByRole('heading', { name: 'Human Judgment' }).count(), 0);

      await page.getByRole('button', { name: 'Model', exact: true }).click();
      await page.getByRole('button', { name: /^C35 / }).click();
      const formula = page.getByLabel('C35 · Formula / value');
      await formula.fill('=C35+1');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('alert').filter({ hasText: 'Circular formula reference' }).waitFor();
      await formula.fill('=B35*(1+B11)+10000');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('button', { name: 'Restore original' }).waitFor();
      await page.getByRole('button', { name: /^D35 / }).click();
      assert.equal(await page.getByLabel('D35 · Formula / value').inputValue(), '=C35*(1+$B11)');
      await page.getByRole('button', { name: /^B18 / }).click();
      await page.getByLabel('B18 · Formula / value').fill('260');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('button', { name: 'B18 260', exact: true }).waitFor();

      const newProject = page.getByRole('button', { name: 'New Project' });
      const dismiss = page.waitForEvent('dialog').then((dialog) => dialog.dismiss());
      await Promise.all([dismiss, newProject.click()]);
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Project (.json)' }).click()]);
      const saved = await readFile(await download.path());
      const data = JSON.parse(saved);
      assert.equal(createHash('sha256').update(Buffer.from(data.file.data, 'base64')).digest('hex'),
        createHash('sha256').update(await readFile(workbook)).digest('hex'));
      assert.deepEqual(data.settings.modelEdits, { B18: 260, C35: '=B35*(1+B11)+10000' });
      assert.equal(data.settings.scenarios[0].B8, .06);
      assert.deepEqual(data.settings.confirmedSetup.variables.map(({ cell }) => cell), ['B8', 'B9', 'B10', 'B11']);
      await newProject.click();
      assert.equal(await worksheet.count(), 0);
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open Project (.json)' }).click()]);
      await chooser.setFiles({ name: 'restored.scenario.json', mimeType: 'application/json', buffer: saved });
      await page.getByText('Project opened', { exact: true }).waitFor();
      await page.getByText(/User-confirmed mappings/).waitFor();
      await page.getByRole('button', { name: /^C35 / }).click();
      assert.equal(await page.getByLabel('C35 · Formula / value').inputValue(), '=B35*(1+B11)+10000');
      assert.equal(await page.getByLabel('C43 · Defined additional machines').inputValue(), '6');
      await upload.setInputFiles({ name: 'unsupported.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('wrong') });
      await page.getByRole('alert').filter({ hasText: 'Unsupported workbook' }).waitFor();
      await upload.setInputFiles({ name: 'warehouse-discovery.xlsx', mimeType: 'application/octet-stream', buffer: discoveryFixture() });
      await page.getByRole('heading', { name: 'Review Suggested Setup' }).waitFor();
      await page.getByText(/F12 · An assumption label/).waitFor();
      await page.getByText(/F28 \/ H28 · Calculated economic output/).waitFor();
      assert.ok(await page.getByRole('button', { name: 'Use Suggested Setup' }).isDisabled());
      await page.getByRole('button', { name: 'Remove F12' }).click();
      await page.getByRole('button', { name: /^F12 / }).click();
      await page.getByRole('button', { name: 'Add selected cell to Uncertain variables' }).click();
      await page.getByRole('button', { name: 'Remove F12' }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await page.close();
      process.stdout.write(`Chrome ${width}px passed\n`);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
check().catch((error) => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
