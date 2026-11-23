const assert = require('node:assert/strict');
const { readFile, mkdir } = require('node:fs/promises');
const { resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check() {
  const browser = await chromium.launch({ channel: 'chrome' });
  const output = process.env.SCENARIO_EXPORT_TEST_DIR;
  if (output) await mkdir(output, { recursive: true });
  try {
    for (const [label, filename, width] of [
      ['original', process.env.SCENARIO_REFERENCE_WORKBOOK, 1440],
      ['second', process.env.SCENARIO_SECOND_WORKBOOK, 390],
    ]) {
      const page = await browser.newPage({ acceptDownloads: true, viewport: { width, height: 900 } });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(process.env.SCENARIO_URL || 'http://127.0.0.1:4180/');
      const [upload] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Upload Excel' }).click()]);
      await upload.setFiles(filename);
      await page.getByText(/Suggested mappings/).waitFor();
      const decisions = page.getByRole('table', { name: 'Decision Variables and Alternatives' });
      assert.equal(await decisions.locator('tbody tr').count(), 1);
      assert.equal(await decisions.getByRole('button').count(), 0);
      assert.equal(await decisions.getByRole('columnheader').count(), 4);
      assert.equal(await page.getByRole('table', { name: 'Uncertain Variables and Scenarios' }).getByRole('rowheader').count(), 4);
      assert.equal(await page.getByRole('button', { name: 'Upload Excel' }).count(), 1);
      assert.equal(await page.getByRole('button', { name: 'Edit Mappings' }).evaluate((element) => element.offsetWidth), 44);
      assert.equal(await decisions.getByText('Output slot').count(), 0);
      if (output) await page.locator('.mapped-workspace > div:first-child > section').first()
        .screenshot({ path: resolve(output, label + '-configuration.png') });
      assert.ok(await page.getByRole('button', { name: 'Scenario Results', exact: true }).isDisabled());
      await page.getByRole('button', { name: 'Confirm Suggestions' }).click();
      if (!await page.getByText('User-confirmed mappings').count())
        assert.fail(await page.getByRole('alert').allTextContents());
      await page.getByRole('cell', { name: '17,054,400', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Decision Comparison', exact: true }).click();
      await page.getByText(/Boundary indication: 0.0/).waitFor();
      await page.getByRole('button', { name: 'Sensitivity', exact: true }).click();
      await page.getByRole('img', { name: /Objective curves/ }).waitFor();
      await page.getByLabel(/Sales demand growth slider/).fill('0.08');
      await page.getByText(/Live Total profit/).waitFor();
      await page.getByRole('button', { name: 'Reset exploration' }).click();
      assert.equal(Number(await page.getByLabel(/Sales demand growth slider/).inputValue()), 0.06);
      await page.getByRole('button', { name: 'Economic Model', exact: true }).click();
      if (label === 'original') await page.getByLabel('Worksheet', { exact: true }).selectOption('Capital planning economic model');
      await page.getByRole('button', { name: /^C35 / }).click();
      assert.equal(await page.getByLabel(/C35 · Formula/).getAttribute('readonly'), '');
      await page.getByRole('button', { name: 'Edit Mappings' }).click();
      await page.getByRole('button', { name: 'Correct Model' }).click();
      assert.equal(await page.getByRole('button', { name: 'Edit Mappings' }).count(), 1);
      await page.getByRole('button', { name: /^C35 / }).click();
      if (output) await page.locator('.output-panel > section').first().screenshot({ path: resolve(output, label + '-correct-model.png') });
      await page.getByLabel(/C35 · Formula/).fill('=B35*1.02+1000');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByText(/Analysis is stale/).waitFor();
      await page.getByRole('button', { name: 'Undo model correction' }).click();
      assert.equal(await page.getByText(/Analysis is stale/).count(), 0);
      await page.getByLabel(/C35 · Formula/).fill('=B35*1.02+10000');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('button', { name: /^C35 4,090,000/ }).waitFor();
      await page.getByRole('button', { name: 'A1', exact: true }).click();
      await page.getByLabel(/A1 · Formula/).fill('V0.3 export validation');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('button', { name: /^A1 V0.3 export validation/ }).waitFor();
      assert.ok(await page.getByRole('button', { name: 'Scenario Results', exact: true }).isDisabled());
      await page.getByRole('button', { name: 'Refresh analysis' }).click();

      for (const [control, suffix] of [['Export Excel Model', 'model'], ['Export Complete Analysis', 'analysis']]) {
        const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: control }).click()]);
        if (output) await download.saveAs(resolve(output, label + '-' + suffix + '.xlsx'));
      }
      const [project] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Project' }).click()]);
      const bytes = await readFile(await project.path());
      const payload = JSON.parse(bytes);
      assert.equal(payload.version, 2);
      assert.equal(payload.workspace.confirmed, true);
      assert.deepEqual(Buffer.from(payload.file.data, 'base64'), await readFile(filename));
      assert.equal(payload.workspace.edits.length, 2);
      await page.getByRole('button', { name: 'New Project' }).click();
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open Project' }).click()]);
      await chooser.setFiles({ name: 'workspace.json', mimeType: 'application/json', buffer: bytes });
      await page.getByText('Project opened').waitFor();
      await page.getByText('User-confirmed mappings').waitFor();
      await page.getByRole('button', { name: 'Scenario Results', exact: true }).click();
      await page.getByRole('cell', { name: '17,044,400', exact: true }).waitFor();

      const configuration = page.locator('.configuration-panel');
      await page.getByRole('button', { name: 'Edit Mappings' }).click();
      assert.equal(await decisions.getByRole('button', { name: /Remove decision variable/ }).count(), 1);
      if (output) await configuration.screenshot({ path: resolve(output, label + '-configuration-edit.png') });
      const objective = page.getByRole('table', { name: 'Objectives and Outputs' }).locator('tbody tr').first();
      await objective.getByRole('button', { name: /^Map output cell: C39/ }).click();
      if (label === 'original') await page.getByLabel('Worksheet', { exact: true }).selectOption('Capital planning economic model');
      await page.getByRole('button', { name: /^C38 / }).click();
      await objective.getByRole('button', { name: /^Map output cell: C38/ }).waitFor();
      await page.getByRole('button', { name: 'Undo mapping change' }).click();
      await objective.getByRole('button', { name: /^Map output cell: C39/ }).waitFor();

      const scenarios = page.getByRole('table', { name: 'Uncertain Variables and Scenarios' });
      await scenarios.getByRole('button', { name: /^Label for Sales demand growth:/ }).click();
      await page.getByText(/Select an Excel text cell for Label/).waitFor();
      await page.keyboard.press('Escape');
      assert.equal(await scenarios.locator('[aria-pressed="true"]').count(), 0);
      await scenarios.getByRole('button', { name: /^Label for Sales demand growth:/ }).click();
      await page.getByRole('button', { name: 'Clear mapping' }).click();
      const inputAddress = label === 'original' ? 'B8' : 'I9';
      await scenarios.getByRole('button', { name: new RegExp('^Variable input for ' + inputAddress + ':') }).click();
      await page.locator('.sheet-grid').getByRole('button', { name: new RegExp('^' + inputAddress + ' ') }).click();
      await scenarios.getByRole('button', { name: /^Label for Sales demand growth:/ }).waitFor();
      await scenarios.getByRole('button', { name: /^Scenario name 1: Likely case/ }).click();
      if (label === 'original') await page.getByLabel('Worksheet', { exact: true }).selectOption('Scenario Summary');
      const columns = label === 'original' ? ['E6', 'E8', 'E9'] : ['I9', 'I11', 'I12'];
      await page.getByRole('button', { name: new RegExp('^' + columns[0] + ' ') }).click();
      await page.getByRole('button', { name: new RegExp('^' + columns[1] + ' ') }).click({ modifiers: ['Shift'] });
      await page.getByRole('alert').filter({ hasText: 'same number' }).waitFor();
      await page.getByRole('button', { name: new RegExp('^' + columns[2] + ' ') }).click({ modifiers: ['Shift'] });
      await page.getByText('Review batch assignments').waitFor();
      assert.equal(await page.locator('.mapping-preview li').count(), 4);
      await page.getByRole('button', { name: 'Apply batch' }).click();
      await page.getByText(/Suggested mappings/).waitFor();
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      await page.getByRole('button', { name: 'Confirm Suggestions' }).click();
      await page.getByText('User-confirmed mappings').waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'Wide configuration tables must scroll internally on ' + width + 'px screens.');
      assert.deepEqual(errors, []);
      if (output) await page.screenshot({ path: resolve(output, label + '-v03-results.png'), fullPage: true });
      await page.getByRole('button', { name: 'Edit Mappings' }).click();
      await decisions.getByRole('button', { name: 'Remove alternative Decision 1', exact: true }).click();
      assert.equal(await decisions.locator('tbody tr').count(), 1);
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      await page.getByRole('button', { name: 'Confirm Suggestions' }).click();
      await page.getByRole('cell', { name: '15,820,200', exact: true }).waitFor();
      await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Project' }).click()]);
      await page.getByText('Project download started').waitFor();
      await page.close();
      process.stdout.write(label + ' mapped workflow and both exports passed at ' + width + 'px\n');
    }
  } finally { await browser.close(); }
}
check().catch((error) => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
