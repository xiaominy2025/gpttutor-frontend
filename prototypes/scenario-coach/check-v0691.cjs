const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server'] });
  const output = process.env.SCENARIO_EXPORT_TEST_DIR;
  try {
    const widths = process.argv[2] ? [Number(process.argv[2])] : [1920, 1440, 1024, 390];
    for (const width of widths) {
      const page = await browser.newPage({ viewport: { width, height: 960 } });
      await page.route('**/api/scenario/management-perspective', (route) => route.fulfill({
        json: { narrative: 'Check verified customer commitments before expanding capacity. Protect cash if early commitments would exceed available financing.' },
      }));
      const snap = (name, locator) => locator
        ? locator.screenshot({ path: resolve(output, width + '-' + name + '.png') })
        : page.screenshot({ path: resolve(output, width + '-' + name + '.png'), fullPage: true });
      await page.goto(process.env.SCENARIO_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.locator('input[accept=".xlsx"]').setInputFiles(process.env.SCENARIO_REFERENCE_WORKBOOK);
      const button = (name) => page.getByRole('button', { name, exact: true });
      const toolbar = page.getByRole('group', { name: 'Workbook views' });
      const worksheet = page.getByRole('region', { name: 'Worksheet cells' });
      const wrap = page.getByRole('table', { name: 'Uncertain Variables and Scenarios' }).locator('..');
      const longCell = worksheet.locator('td[data-text]').filter({ hasText: /.{75}/ }).first();
      await longCell.waitFor();
      assert.ok(await longCell.evaluate((node) => node.clientHeight >= node.scrollHeight &&
        getComputedStyle(node).whiteSpace === 'pre-wrap'));
      await longCell.scrollIntoViewIfNeeded();
      if (width === 1440) {
        await snap('wrapped-worksheet', worksheet);
        const column = (await longCell.getAttribute('data-cell')).match(/^[A-Z]+/)[0];
        const resize = worksheet.getByRole('separator', { name: 'Resize column ' + column });
        const startWidth = await resize.getAttribute('aria-valuenow');
        const initialHeight = await longCell.evaluate((node) => node.clientHeight);
        for (let step = 0; step < 8; step++) await resize.press('ArrowLeft');
        assert.ok(Number(await resize.getAttribute('aria-valuenow')) < Number(startWidth));
        assert.ok(await longCell.evaluate((node) => node.clientHeight >= node.scrollHeight) &&
          await longCell.evaluate((node) => node.clientHeight) >= initialHeight);
        await snap('wrapped-after-resize', worksheet);
      }
      await wrap.evaluate((node) => { node.scrollLeft = node.scrollWidth; });
      assert.ok(await wrap.evaluate((node) => node.scrollWidth <= node.clientWidth || node.scrollLeft > 0));
      if (width === 1440) await snap('configuration-scroll', wrap);
      await page.getByRole('radio', { name: 'Make Profit change primary' }).check();
      await button('Confirm Configuration').click();
      const slider = page.getByRole('slider', { name: 'Sales demand growth slider' });
      await slider.waitFor();
      const line = slider.locator('../..');
      const scenario = Number(await line.locator('.what-if-reference').first().getAttribute('data-value'));
      await slider.fill(String(scenario));
      assert.equal(await line.locator('.what-if-reference-label[hidden]').count(), 1);
      if (width === 1440) await snap('trial-equals-scenario', line);
      const distinct = scenario + (Number(await slider.getAttribute('max')) - scenario) * .071;
      await slider.fill(String(distinct));
      assert.equal(await line.locator('.what-if-reference-label[hidden]').count(), 0);
      if (width === 1440) await snap('trial-differs', line);
      if (width === 1440) {
        await snap('scenario-labels', page.locator('#scenario-results-content'));
        await snap('sensitivity-labels', page.locator('#sensitivity-content'));
      }
      const divider = page.getByRole('separator', { name: /Resize workspace/ });
      if (await divider.isVisible()) {
        const before = await divider.getAttribute('aria-valuenow');
        await divider.press('ArrowRight');
        assert.notEqual(await divider.getAttribute('aria-valuenow'), before);
      }
      await toolbar.getByRole('button', { name: 'De-risking Analysis', exact: true }).click();
      const dial = page.locator('#decision-input-content').getByRole('slider');
      await dial.waitFor();
      if (width === 1440) await snap('de-risking-matching', page.locator('.decision-comparison'));
      await dial.press('ArrowLeft');
      await page.locator('.decision-comparison [data-decision="Alternative Decision"]').waitFor();
      if (width === 1440) await snap('de-risking-differing', page.locator('.decision-comparison'));
      await toolbar.getByRole('button', { name: 'Decision Advisor', exact: true }).click();
      const generate = button('Generate AI Advice');
      assert.equal(await generate.evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(255, 255, 255)');
      const context = page.getByRole('textbox', { name: 'Strategic objectives or business context (optional)' });
      await context.fill('Protect cash while retaining room to expand.');
      await generate.click();
      await page.locator('.perspective-narrative').waitFor();
      const actions = page.getByRole('textbox', { name: 'Your Management Actions' });
      assert.equal(await actions.getAttribute('placeholder'), 'What will you do, monitor, and adjust as conditions evolve?');
      await actions.fill('Check firm customer commitments monthly.');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.activeElement?.blur());
      if (width === 1440) await snap('outlined-advisor', page.locator('#management-perspective-content'));
      await snap('complete-workspace');
      console.log(width + 'px responsive workflow passed');
      await page.close();
    }
  } finally { await browser.close(); }
}
check().catch((error) => { console.error(error); process.exitCode = 1; });
