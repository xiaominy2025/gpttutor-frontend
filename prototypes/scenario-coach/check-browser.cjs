const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFile } = require('node:fs/promises');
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
      assert.equal(await page.getByRole('link', { name: 'Engent Labs home' }).getAttribute('href'), 'https://www.engentlabs.com/');
      assert.equal(await page.getByRole('link', { name: 'Explore Decision Tools' }).getAttribute('href'), 'https://www.engentlabs.com/explore');
      const menu = page.getByLabel('Account: Session unavailable');
      await menu.focus();
      await page.keyboard.press('Enter');
      assert.ok(await page.getByText('Account services are unavailable').isVisible());
      await page.keyboard.press('Escape');
      assert.equal(await menu.evaluate((element) => document.activeElement === element && !element.parentElement.open), true);
      assert.equal(await page.getByRole('button', { name: 'New Project' }).evaluate((element) => element.offsetWidth), 44);

      const upload = page.getByLabel('Verified capital planning workbook');
      await upload.setInputFiles(workbook);
      await page.getByText('Verified workbook loaded', { exact: true }).waitFor();
      const run = page.getByRole('button', { name: 'Run scenarios' });
      await run.click();
      await page.getByRole('cell', { name: '17,054,400', exact: true }).waitFor();
      assert.match(await page.getByText(/Objective equality within/).textContent(), /4%/);
      await page.getByRole('button', { name: 'Generate mock management narrative' }).click();
      await page.getByRole('heading', { name: 'Human Judgment' }).waitFor();

      await page.getByRole('button', { name: 'Add scenario' }).click();
      const custom = page.getByRole('group', { name: 'Scenario 4' });
      await custom.getByLabel('Demand change').fill('-8');
      await page.getByLabel('C43').fill('6');
      await page.getByLabel('D43').fill('2');
      await run.click();
      await page.getByRole('rowheader', { name: 'Scenario 4', exact: true }).first().waitFor();

      const newProject = page.getByRole('button', { name: 'New Project' });
      const dismiss = page.waitForEvent('dialog').then((dialog) => dialog.dismiss());
      await Promise.all([dismiss, newProject.click()]);
      assert.equal(await page.getByLabel('C43').inputValue(), '6');
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Save Project' }).click(),
      ]);
      const saved = await download.path();
      const data = JSON.parse(await readFile(saved, 'utf8'));
      assert.equal(createHash('sha256').update(Buffer.from(data.file.data, 'base64')).digest('hex'),
        createHash('sha256').update(await readFile(workbook)).digest('hex'));
      await newProject.click();
      assert.ok(await run.isDisabled());
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open Project' }).click()]);
      await chooser.setFiles({ name: 'restored.scenario.json', mimeType: 'application/json', buffer: await readFile(saved) });
      await page.getByText('Project opened', { exact: true }).waitFor();
      assert.equal(await page.getByLabel('C43').inputValue(), '6');
      assert.equal(await page.getByRole('group', { name: 'Scenario 4' }).getByLabel('Demand change').inputValue(), '-8');
      await upload.setInputFiles({ name: 'unsupported.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('wrong') });
      await page.getByRole('alert').waitFor();
      assert.match(await page.getByRole('alert').textContent(), /Unsupported workbook/);
      assert.equal(await page.getByLabel('C43').inputValue(), '6');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await page.close();
      process.stdout.write(`Chrome ${width}px passed\n`);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
check().catch((error) => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
