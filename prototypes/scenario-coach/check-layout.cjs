const assert = require('node:assert/strict');
const { mkdir, readFile, writeFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function check() {
  const stage = process.argv[2];
  assert.ok(['before', 'after'].includes(stage));
  const output = process.env.SCENARIO_EXPORT_TEST_DIR;
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const [label, workbook] of [['original', process.env.SCENARIO_REFERENCE_WORKBOOK], ['second', process.env.SCENARIO_SECOND_WORKBOOK]]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      await page.goto(process.env.SCENARIO_URL);
      await page.locator('input[accept=".xlsx"]').setInputFiles(workbook);
      const button = (name) => page.getByRole('button', { name, exact: true });
      await page.getByRole('radio', { name: 'Make Profit change primary' }).check();
      await button('Confirm Configuration').click();
      await button('What-If Analysis').click();
      const content = page.locator('#sensitivity-content');
      const panel = content.locator('..');
      const tornado = content.getByRole('region', { name: 'Tornado chart' });
      await tornado.locator('.tornado-track').first().waitFor();
      await page.mouse.move(0, 0);
      const geometry = async () => ({
        panel: (await panel.boundingBox()).height,
        row: (await tornado.locator('.tornado-row').first().boundingBox()).height,
        track: (await tornado.locator('.tornado-track').first().boundingBox()).width,
        result: (await page.locator('#scenario-results-content .what-if-track').first().boundingBox()).width,
        curve: Number(await content.locator('svg[role="img"]').getAttribute('data-plot-width')),
      });
      const numbers = async () => ({
        results: await page.locator('#scenario-results-content output').evaluateAll((nodes) => nodes.map((node) => node.dataset.value)),
        rows: await tornado.locator('.tornado-row').evaluateAll((nodes) => nodes.map(({ dataset }) =>
          [dataset.variable, dataset.min, dataset.max, dataset.spread])),
        point: await content.locator('.sensitivity-current').getAttribute('data-value'),
        segments: await content.locator('.sensitivity-curve-line').evaluateAll((nodes) => nodes.map((node) => [
          node.dataset.start, node.dataset.end, node.getAttribute('stroke'),
        ])),
      });
      const initial = await geometry();
      const baseline = await numbers();
      await panel.screenshot({ path: resolve(output, label + '-sensitivity-' + stage + '.png') });
      const sliders = page.locator('#what-if-content').getByRole('slider');
      for (const [index, value] of [.07, .035, .015, .025].entries()) await sliders.nth(index).fill(String(value));
      const custom = await numbers();
      assert.deepEqual(custom.rows, baseline.rows);
      const file = resolve(output, label + '-layout-before.json');
      if (stage === 'before') await writeFile(file, JSON.stringify({ initial, baseline, custom }, null, 2));
      else {
        const prior = JSON.parse(await readFile(file, 'utf8'));
        assert.deepEqual(baseline, prior.baseline);
        assert.deepEqual(custom, prior.custom);
        assert.ok(initial.panel < prior.initial.panel && initial.row <= prior.initial.row * .85);
        const headers = content.locator('.sensitivity-heading');
        assert.equal(await headers.count(), 2);
        for (const header of await headers.all()) {
          const [title, caption] = await Promise.all([header.locator('h3').boundingBox(), header.locator('p').boundingBox()]);
          assert.ok(Math.abs(title.y - caption.y) < 8);
        }
        const labelChecks = await tornado.locator('.tornado-row').evaluateAll((rows) => rows.map((row) => {
          const track = row.querySelector('.tornado-track').getBoundingClientRect();
          const minimum = row.querySelector('.tornado-low'), maximum = row.querySelector('.tornado-high');
          return [getComputedStyle(minimum).backgroundColor, minimum.getBoundingClientRect().bottom <= track.top,
            !maximum || maximum.getBoundingClientRect().top >= track.bottom];
        }));
        assert.ok(labelChecks.every(([background, above, below]) => background === 'rgba(0, 0, 0, 0)' && above && below));
        assert.match(await tornado.locator('.tornado-low').first().innerText(), /−/);
        assert.ok(Math.abs(initial.track - initial.result) < 2 && initial.curve > initial.track * .74);
        await page.screenshot({ path: resolve(output, label + '-workspace.png'), fullPage: true });
        const result = page.locator('#scenario-results-content [data-primary="true"] output');
        await button('Reset exploration').click();
        const rounded = await result.evaluate((node) => node.firstChild.textContent);
        const exact = await result.getAttribute('title');
        await sliders.nth(1).fill('0.0201');
        assert.equal(await result.evaluate((node) => node.firstChild.textContent), rounded);
        assert.notEqual(await result.getAttribute('title'), exact);
        await page.setViewportSize({ width: 1024, height: 900 });
        const divider = page.getByRole('separator', { name: 'Resize workspace panels' });
        for (let step = 0; step < 6; step++) await divider.press('ArrowRight');
        const narrower = await geometry();
        assert.ok(narrower.track < initial.track && narrower.curve < initial.curve &&
          Math.abs(narrower.track - narrower.result) < 2);
        assert.ok(await headers.evaluateAll((items) => items.some((header) =>
          header.querySelector('p').offsetTop > header.querySelector('h3').offsetTop + 8)));
        await divider.evaluate((node) => node.blur());
        await panel.screenshot({ path: resolve(output, label + '-sensitivity-narrow.png') });
        await page.setViewportSize({ width: 390, height: 900 });
        await content.locator('svg[role="img"]').waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await panel.screenshot({ path: resolve(output, label + '-sensitivity-mobile.png') });
        await writeFile(resolve(output, label + '-layout-after.json'), JSON.stringify({ initial, narrower }, null, 2));
      }
      console.log(label, stage, initial);
      await page.close();
    }
  } finally { await browser.close(); }
}

check().catch((error) => { console.error(error); process.exitCode = 1; });
