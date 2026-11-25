const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');

const shortContext = 'Protect liquidity.\nReview customer commitments.\nExpand capacity in stages if feasible.';
const wrappingContext = 'Confirm customer commitments and preserve liquidity before advancing the capacity plan. '.repeat(3);
const longContext = Array.from({ length: 12 }, (_, i) => 'Review demand and liquidity at checkpoint ' + (i + 1) + '.').join('\n');

async function check() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server'] });
  try {
    const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
    const save = (selector, name) => page.locator(selector).screenshot({
      path: resolve(process.env.SCENARIO_EXPORT_TEST_DIR, 'after-' + name + '.png'),
    });
    const workspace = (name) => page.screenshot({
      path: resolve(process.env.SCENARIO_EXPORT_TEST_DIR, 'after-' + name + '.png'), fullPage: true,
    });
    await page.goto(process.env.SCENARIO_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.locator('input[accept=".xlsx"]').setInputFiles(process.env.SCENARIO_REFERENCE_WORKBOOK);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const views = page.getByRole('group', { name: 'Workbook views' });
    const view = (name) => views.getByRole('button', { name, exact: true });
    await page.getByRole('radio', { name: 'Make Profit change primary' }).check();
    await button('Confirm Configuration').click();
    const outcomes = page.locator('#scenario-results-content .what-if-scale').first();
    const shared = outcomes.locator('.what-if-reference[data-coincides]');
    assert.equal(await shared.count(), 1);
    assert.equal(await shared.locator('[data-scenario]').count(), 1);
    assert.equal(await outcomes.locator('.what-if-current').count(), 1);
    assert.equal(await outcomes.locator('.what-if-reference-label[hidden]').count(), 1);
    assert.equal(await outcomes.locator('output').getAttribute('data-value'), await shared.getAttribute('data-value'));
    await save('#scenario-results-content', 'coincident');
    await page.getByRole('slider', { name: 'Sales demand growth slider' }).fill('0.054');
    assert.equal(await shared.count(), 0);
    assert.equal(await outcomes.locator('.what-if-reference-label[hidden]').count(), 0);
    await save('#scenario-results-content', 'differing');

    const assertZero = async (selector) => {
      const zero = page.locator(selector + ' .chart-zero');
      assert.equal(await zero.count(), 1);
      const label = zero.locator('..').locator('text');
      assert.equal(await label.evaluate(node => node.firstChild.textContent), '$0');
      assert.equal(Number(await label.getAttribute('y')) - 4, Number(await zero.getAttribute('y1')));
    };
    await assertZero('.sensitivity-detail');
    await save('.sensitivity-detail', 'zero-line');
    await save('.tornado', 'tornado');
    for (const name of ['Economic Model', 'De-risking Analysis', 'Decision Advisor']) await view(name).click();
    await assertZero('.decision-comparison');
    await save('.decision-comparison', 'comparison');

    const context = page.getByRole('textbox', { name: 'Strategic objectives or business context (optional)' });
    const field = () => context.evaluate(node => ({
      height: node.offsetHeight, scroll: node.scrollHeight, client: node.clientHeight, bottom: node.getBoundingClientRect().bottom,
    }));
    const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await settle();
    const initial = await field();
    await context.fill(shortContext);
    await settle();
    const short = await field();
    assert.ok(short.height > initial.height && short.scroll <= short.client, JSON.stringify({ initial, short }));
    const generate = button('Generate AI Advice');
    const sparkleBottom = async () => generate.evaluate(node => node.getBoundingClientRect().bottom);
    assert.ok(Math.abs(await sparkleBottom() - short.bottom) <= 1);
    await save('#management-perspective-content', 'advisor-short');
    await context.fill(longContext);
    await settle();
    const tall = await field();
    assert.ok(tall.height > short.height && tall.scroll > tall.client && tall.height <= 180);
    await save('#management-perspective-content', 'advisor-long');
    await context.fill(wrappingContext);
    await settle();
    const wide = await field();
    const divider = page.getByRole('separator', { name: 'Resize workspace panels' });
    for (let i = 0; i < 6; i++) await divider.press('ArrowRight');
    await settle();
    assert.ok((await field()).height > wide.height);
    assert.ok(Math.abs(await sparkleBottom() - (await field()).bottom) <= 1);
    await save('#management-perspective-content', 'advisor-resized');
    await context.fill('');
    await settle();
    assert.equal((await field()).height, initial.height);
    await context.fill(shortContext);
    let requests = 0;
    await page.route('**/api/scenario/management-perspective', route => {
      requests++;
      assert.equal(route.request().postDataJSON().businessContext, shortContext);
      return route.fulfill({ json: { narrative: 'Review customer commitments and feasibility before investing.' } });
    });
    await generate.click();
    await page.locator('.perspective-narrative').waitFor();
    await Promise.all([page.waitForResponse('**/api/scenario/management-perspective'), generate.click()]);
    assert.equal(requests, 2);
    for (const width of [1920, 1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await settle();
      const layout = await page.locator('.workspace-group').evaluateAll(nodes => nodes.map(node =>
        [...node.children].map(child => child.getBoundingClientRect().top)));
      assert.ok(layout.every(([left, right]) => width > 810 ? Math.abs(left - right) < 1 : left < right));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.ok(Math.abs(await sparkleBottom() - (await field()).bottom) <= 1);
      await workspace(width === 390 ? 'mobile' : 'workspace-' + width);
    }
    const [download] = await Promise.all([page.waitForEvent('download'), button('Save Project (.json)').click()]);
    const saved = await readFile(await download.path());
    assert.equal(JSON.parse(saved).workspace.businessContext, shortContext);
    await page.locator('input[accept=".json"]').setInputFiles({
      name: 'restored-context.json', mimeType: 'application/json', buffer: saved,
    });
    await page.getByText('Project opened').waitFor();
    await view('Decision Advisor').click();
    assert.equal(await context.inputValue(), shortContext);
    await settle();
    const restored = await field();
    assert.ok(restored.height > initial.height && restored.scroll <= restored.client);
    await page.evaluate(async () => {
      const { createElement } = (await import('/node_modules/.vite/deps/react.js')).default;
      const { createRoot } = (await import('/node_modules/.vite/deps/react-dom_client.js')).default;
      const { OutcomeScale } = await import('/WhatIfWorkspace.jsx');
      const fixture = document.createElement('section');
      fixture.id = 'rounded-outcome-fixture';
      document.querySelector('main').prepend(fixture);
      createRoot(fixture).render(createElement(OutcomeScale, {
        points: [{ value: 1_102_000, title: 'Scenario', i: 0 }],
        scale: [1_000_000, 1_200_000], value: 1_101_000, format: '$', label: 'Rounded outcomes',
      }));
    });
    const rounded = page.locator('#rounded-outcome-fixture');
    await rounded.locator('.what-if-reference-label').waitFor();
    assert.equal(await rounded.locator('.what-if-reference-label').textContent(), '$1.1M');
    assert.equal(await rounded.locator('output').evaluate(node => node.firstChild.textContent), '$1.1M');
    assert.equal(await rounded.locator('.what-if-reference[data-coincides]').count(), 0);
    console.log('Scenario labels, zero axes, context reflow and restore, fresh mock generation, and aligned workspaces passed');
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
