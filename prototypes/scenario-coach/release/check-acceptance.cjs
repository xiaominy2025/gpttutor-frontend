const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { mkdir, readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const endpoint = '**/api/scenario/management-perspective';
const output = process.env.SCENARIO_EXPORT_TEST_DIR;
const textBuffer = (name, content) => ({
  name, mimeType: 'application/octet-stream', buffer: Buffer.from(content),
});
const hash = async (path) => createHash('sha256').update(await readFile(path)).digest('hex');

async function open(browser, width) {
  const page = await browser.newPage({ acceptDownloads: true, viewport: { width, height: 900 } });
  await page.goto(process.env.SCENARIO_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  assert.match(await page.title(), /V0\.9\b/);
  return page;
}

async function check() {
  await mkdir(output, { recursive: true });
  if (process.env.SCENARIO_RC_STATIC !== '1') {
    const origin = new URL(process.env.SCENARIO_URL).origin;
    const root = await fetch(origin + '/', { headers: { Accept: 'text/html' } });
    const cookie = root.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
    const url = origin + '/api/scenario/management-perspective';
    for (const headers of [{ Origin: origin }, { Origin: 'https://example.invalid', Cookie: cookie }]) {
      const denied = await fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}' });
      assert.equal(denied.status, 403);
      assert.equal(denied.headers.get('cache-control'), 'no-store');
    }
    console.log('Local missing-session and wrong-origin requests denied without dispatch');
  }
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server'] });
  try {
    for (const [name, file, width] of [
      ['original', process.env.SCENARIO_REFERENCE_WORKBOOK, 1440],
      ['second', process.env.SCENARIO_SECOND_WORKBOOK, 390],
    ]) {
      const source = await hash(file);
      const page = await open(browser, width);
      const workbook = page.locator('input[accept=".xlsx"]');
      const project = page.locator('input[accept=".json"]');
      const alert = page.getByRole('alert');
      await workbook.setInputFiles(textBuffer('damaged.xlsx', 'invalid ZIP'));
      await alert.waitFor();
      await project.setInputFiles(textBuffer('damaged.json', '{'));
      await alert.waitFor();
      await project.setInputFiles(textBuffer('unsupported.json', JSON.stringify({
        application: 'engent-labs-scenario-coach', version: 99, file: { name: 'workbook.xlsx', data: '' },
      })));
      await page.getByText('Choose a valid Scenario Analysis Coach project.').waitFor();
      await workbook.setInputFiles(file);
      await page.getByRole('radio', { name: 'Make Profit change primary' }).check();
      await page.getByRole('button', { name: 'Confirm Configuration' }).click();
      await page.getByRole('slider', { name: 'Sales demand growth slider' }).fill('0.054');
      const views = page.getByRole('group', { name: 'Workbook views' });
      await views.getByRole('button', { name: 'De-risking Analysis', exact: true }).click();
      await page.locator('#decision-input-content').getByRole('slider').press('ArrowLeft');
      await views.getByRole('button', { name: 'Decision Advisor', exact: true }).click();
      const advisor = page.locator('#management-perspective-content');
      const generate = advisor.getByRole('button', { name: 'Generate AI Advice' });
      const strategic = advisor.getByRole('textbox', { name: 'Strategic objectives or business context (optional)' });
      const actions = advisor.getByRole('textbox', { name: 'Your Management Actions' });
      await strategic.fill('Verify customer commitments before changing capacity.');
      await actions.fill('Review the demand signal at the next investment meeting.');
      await page.locator('#discover-insights-content .advisor-question').first().waitFor();
      const staticBuild = process.env.SCENARIO_RC_STATIC === '1';
      if (staticBuild) {
        assert.ok(await generate.isDisabled());
        await advisor.getByText('AI advice is unavailable in this release candidate.').waitFor();
      } else {
        for (const [status, message] of [[503, 'AI temporarily unavailable'], [429, 'Shared allowance exhausted'], [401, 'Shared session expired']]) {
          const stub = route => route.fulfill({ status, json: { error: message } });
          await page.route(endpoint, stub);
          await generate.click();
          await advisor.getByRole('alert').filter({ hasText: message }).waitFor();
          await page.unroute(endpoint, stub);
          assert.equal(await actions.inputValue(), 'Review the demand signal at the next investment meeting.');
          assert.equal(await page.locator('#discover-insights-content .advisor-question').count(), 3);
        }
        const interrupted = route => route.abort('internetdisconnected');
        await page.route(endpoint, interrupted);
        await generate.click();
        await advisor.getByRole('alert').filter({ hasText: 'AI did not respond' }).waitFor();
        await page.unroute(endpoint, interrupted);
      }
      for (const [control, slug] of [['Save Project (.json)', 'project.json'],
        ['Export Economic Model (.xlsx)', 'accepted-model.xlsx'], ['Export Complete Analysis (.xlsx)', 'accepted-analysis.xlsx']]) {
        const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: control, exact: true }).click()]);
        await download.saveAs(resolve(output, name + '-' + slug));
      }
      await page.close();
      const clean = await open(browser, width);
      await clean.locator('input[accept=".json"]').setInputFiles(resolve(output, name + '-project.json'));
      await clean.getByText('Project opened').waitFor();
      assert.equal(Number(await clean.getByRole('slider', { name: 'Sales demand growth slider' }).inputValue()), .06);
      await clean.getByRole('group', { name: 'Workbook views' }).getByRole('button', { name: 'Decision Advisor' }).click();
      assert.equal(await clean.getByRole('textbox', { name: 'Strategic objectives or business context (optional)' }).inputValue(),
        'Verify customer commitments before changing capacity.');
      assert.equal(await clean.getByRole('textbox', { name: 'Your Management Actions' }).inputValue(),
        'Review the demand signal at the next investment meeting.');
      const saved = JSON.parse(await readFile(resolve(output, name + '-project.json'), 'utf8'));
      assert.equal(createHash('sha256').update(Buffer.from(saved.file.data, 'base64')).digest('hex'), source);
      assert.equal(await hash(file), source);
      await clean.close();
      console.log(name + ' clean acceptance, failure controls, project round-trip and exports passed at ' + width + ' px');
    }
  } finally {
    await browser.close();
  }
}

check().catch(error => { console.error(error); process.exitCode = 1; });
