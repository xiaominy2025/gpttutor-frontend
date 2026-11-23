const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check() {
  const workbook = process.env.SCENARIO_REFERENCE_WORKBOOK;
  assert.ok(workbook, 'Set SCENARIO_REFERENCE_WORKBOOK to the original workbook path.');
  const browser = await chromium.launch({ channel: 'chrome' });
  const errors = [];
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 920 }, acceptDownloads: true });
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(process.env.SCENARIO_URL || 'http://127.0.0.1:4173/');
      const menu = page.getByLabel('Account: Session unavailable');
      await menu.focus();
      await page.keyboard.press('Enter');
      await page.getByText('Account services are unavailable').waitFor();
      await page.keyboard.press('Escape');
      assert.ok(await menu.evaluate((element) => document.activeElement === element && !element.parentElement.open));
      assert.equal(await page.getByRole('button', { name: 'New Project' }).evaluate((element) => element.offsetWidth), 44);

      const upload = page.getByLabel('Verified capital planning workbook');
      await upload.setInputFiles(workbook);
      await page.getByText('Verified workbook loaded', { exact: true }).waitFor();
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
      await page.locator('.scenario-item').last().getByLabel('Demand change (%)', { exact: true }).fill('-8');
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
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Project' }).click()]);
      const saved = await readFile(await download.path());
      const data = JSON.parse(saved);
      assert.equal(createHash('sha256').update(Buffer.from(data.file.data, 'base64')).digest('hex'),
        createHash('sha256').update(await readFile(workbook)).digest('hex'));
      assert.deepEqual(data.settings.modelEdits, { B18: 260, C35: '=B35*(1+B11)+10000' });
      assert.equal(data.settings.scenarios[0].B8, .06);
      await newProject.click();
      assert.equal(await worksheet.count(), 0);
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open Project' }).click()]);
      await chooser.setFiles({ name: 'restored.scenario.json', mimeType: 'application/json', buffer: saved });
      await page.getByText('Project opened', { exact: true }).waitFor();
      await page.getByRole('button', { name: /^C35 / }).click();
      assert.equal(await page.getByLabel('C35 · Formula / value').inputValue(), '=B35*(1+B11)+10000');
      assert.equal(await page.getByLabel('C43 · Defined additional machines').inputValue(), '6');
      await upload.setInputFiles({ name: 'unsupported.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('wrong') });
      await page.getByRole('alert').filter({ hasText: 'Unsupported workbook' }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await page.close();
      process.stdout.write(`Chrome ${width}px passed\n`);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
check().catch((error) => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
