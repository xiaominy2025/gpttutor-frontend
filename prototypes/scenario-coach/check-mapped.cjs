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
      await page.getByLabel('Excel economic model').setInputFiles(filename);
      await page.getByText(/Provisional mappings/).waitFor();
      assert.ok(await page.getByRole('button', { name: 'Scenario Results', exact: true }).isDisabled());
      await page.getByRole('button', { name: 'Use Suggested Setup' }).click();
      if (!await page.getByText('User-confirmed mappings').count())
        assert.fail(await page.getByRole('alert').allTextContents());
      await page.getByRole('cell', { name: '17,054,400', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Decision Comparison', exact: true }).click();
      await page.getByText(/Boundary indication: 0.0/).waitFor();
      await page.getByRole('button', { name: 'Sensitivity', exact: true }).click();
      await page.getByRole('img', { name: /Objective curves/ }).waitFor();
      await page.getByLabel(/Sales demand growth slider/).fill('0.08');
      await page.getByText(/Live Total profit/).waitFor();
      await page.getByRole('button', { name: 'Economic Model', exact: true }).click();
      if (label === 'original') await page.getByLabel('Worksheet', { exact: true }).selectOption('Capital planning economic model');
      await page.getByRole('button', { name: /^C35 / }).click();
      await page.getByLabel(/C35 · Formula/).fill('=B35*1.02+10000');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('button', { name: /^C35 4,090,000/ }).waitFor();
      await page.getByRole('button', { name: 'A1', exact: true }).click();
      await page.getByLabel(/A1 · Formula/).fill('V0.3 export validation');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('button', { name: /^A1 V0.3 export validation/ }).waitFor();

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

      const objective = page.getByRole('row', { name: /Primary objective/ });
      await objective.getByRole('button', { name: 'Map outputs' }).click();
      if (label === 'original') await page.getByLabel('Worksheet', { exact: true }).selectOption('Capital planning economic model');
      await page.getByRole('button', { name: /^C39 / }).click();
      await page.getByRole('button', { name: /^D39 / }).click({ modifiers: ['Shift'] });
      await page.getByRole('button', { name: 'Apply selected mapping' }).click();
      await page.getByText(/Provisional mappings/).waitFor();
      await page.getByRole('button', { name: 'Use Suggested Setup' }).click();
      await page.getByText('User-confirmed mappings').waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      assert.deepEqual(errors, []);
      if (output) await page.screenshot({ path: resolve(output, label + '-v03-results.png'), fullPage: true });
      await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Project' }).click()]);
      await page.getByText('Project download started').waitFor();
      await page.close();
      process.stdout.write(label + ' mapped workflow and both exports passed at ' + width + 'px\n');
    }
  } finally { await browser.close(); }
}
check().catch((error) => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
