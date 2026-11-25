const assert = require('node:assert/strict');
const { readFile, mkdir } = require('node:fs/promises');
const { resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { unzipSync, strFromU8 } = require('fflate');
async function drag(page, first, last) {
  await last.scrollIntoViewIfNeeded();
  await first.scrollIntoViewIfNeeded();
  const a = await first.boundingBox(), b = await last.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}

async function checkPopupBounds(popup, row) {
  const box = await popup.boundingBox();
  const { width, height } = await popup.evaluate(() => ({
    width: document.documentElement.clientWidth, height: document.documentElement.clientHeight,
  }));
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1);
  if (!row) return;
  const target = await row.boundingBox();
  assert.ok(box.x >= target.x + target.width || box.x + box.width <= target.x ||
    box.y >= target.y + target.height || box.y + box.height <= target.y, 'Popup should keep the affected row visible');
}

async function check() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server'] });
  const output = process.env.SCENARIO_EXPORT_TEST_DIR;
  if (output) await mkdir(output, { recursive: true });
  try {
    const excelCases = process.env.SCENARIO_WHAT_IF_FIXTURE ? JSON.parse((await readFile(process.env.SCENARIO_WHAT_IF_FIXTURE, 'utf8')).replace(/^\uFEFF/, '')) : null;
    const correctedCases = process.env.SCENARIO_CORRECTED_FIXTURE
      ? JSON.parse((await readFile(process.env.SCENARIO_CORRECTED_FIXTURE, 'utf8')).replace(/^\uFEFF/, '')) : {};
    const decisionCases = process.env.SCENARIO_DECISION_FIXTURE
      ? JSON.parse((await readFile(process.env.SCENARIO_DECISION_FIXTURE, 'utf8')).replace(/^\uFEFF/, '')) : {};
    for (const [label, filename, width] of [
      ['original', process.env.SCENARIO_REFERENCE_WORKBOOK, 1440],
      ['second', process.env.SCENARIO_SECOND_WORKBOOK, 390],
    ]) {
      const page = await browser.newPage({ acceptDownloads: true, viewport: { width, height: 900 } });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(process.env.SCENARIO_URL || 'http://127.0.0.1:4180/', { waitUntil: 'domcontentloaded', timeout: 45000 });
      assert.match(await page.title(), /V0\.732\b/);
      const button = (name) => page.getByRole('button', { name, exact: true });
      const modelExport = button('Export Economic Model (.xlsx)');
      const analysisExport = button('Export Complete Analysis (.xlsx)');
      const uploads = button('Upload Economic Model');
      const workspaceViews = page.getByRole('group', { name: 'Workbook views' });
      const panel = (title) => page.getByRole('heading', { name: title, exact: true }).getByRole('button');
      const configurationPanelToggle = panel('Analysis Configuration');
      const modelPanelToggle = panel('Data & Model');
      const inputsPanel = panel('What-If Analysis');
      const decisionPanel = panel('De-risking Analysis — Decision Alternatives');
      const assertConfirmedLayout = async () => {
        for (const [toggle, open] of [[configurationPanelToggle, false], [modelPanelToggle, false],
          [inputsPanel, true], [panel('Scenario Results'), true], [panel('Sensitivity Analysis'), true], [decisionPanel, false]]) {
          assert.equal(await toggle.getAttribute('aria-expanded'), String(open));
        }
        assert.ok(await page.locator('#decision-results-content').isHidden());
        for (const [name, pressed] of [['Economic Model', false], ['Scenario Results', true], ['De-risking Analysis', false]]) {
          assert.equal(await workspaceViews.getByRole('button', { name, exact: true }).getAttribute('aria-pressed'), String(pressed));
        }
      };
      const activePanel = () => page.locator('.mapped-workspace').getAttribute('data-active-panel');
      const assertDependentPanels = async (enabled) => {
        for (const toggle of [inputsPanel, decisionPanel]) {
          assert.ok(await toggle.isVisible());
          assert.equal(await toggle.isEnabled(), enabled);
          assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
        }
      };
      const editMappings = async () => {
        if (await configurationPanelToggle.getAttribute('aria-expanded') === 'false') await configurationPanelToggle.click();
        await page.locator('.configuration-panel').click({ position: { x: 4, y: 4 } });
      };
      await page.getByText('Upload an Excel economic model or open an existing analysis project.').waitFor();
      for (const control of [button('New Project'), button('Open Project (.json)'), uploads]) assert.ok(await control.isEnabled());
      for (const control of [button('Save Project (.json)'), modelExport, analysisExport, ...await workspaceViews.getByRole('button').all()]) {
        assert.ok(await control.isDisabled());
      }
      await assertDependentPanels(false);
      assert.notEqual(await modelExport.locator('path').getAttribute('d'), await analysisExport.locator('path').getAttribute('d'));
      if (output && width === 1440) await page.screenshot({ path: resolve(output, 'initial-workspace.png') });
      const [uploadFile] = await Promise.all([page.waitForEvent('filechooser'), uploads.click()]);
      await uploadFile.setFiles(filename);
      await page.getByText(/Configuration requires review/).waitFor();
      await assertDependentPanels(false);
      assert.deepEqual(await page.locator('.workspace-controls h2').allTextContents(),
        ['Analysis Configuration', 'What-If Analysis', 'De-risking Analysis — Decision Alternatives', 'Discover Insights']);
      assert.ok(await modelExport.isEnabled());
      assert.ok(await analysisExport.isDisabled());
      const [replacement] = await Promise.all([page.waitForEvent('filechooser'), button('Replace Economic Model').click()]);
      const dismissed = page.waitForEvent('dialog').then(async (dialog) => {
        assert.match(dialog.message(), /Discard unsaved project changes/);
        await dialog.dismiss();
      });
      await replacement.setFiles({ name: 'cancelled.xlsx', mimeType: 'application/octet-stream', buffer: await readFile(filename) });
      await dismissed;
      assert.equal(await page.getByText('cancelled.xlsx', { exact: true }).count(), 0);
      const decisions = page.getByRole('table', { name: 'Decision Variables' });
      assert.equal(await decisions.locator('tbody tr').count(), 1);
      assert.equal(await decisions.getByRole('columnheader').count(), 2);
      assert.equal(await page.getByRole('table', { name: 'Uncertain Variables and Scenarios' }).getByRole('rowheader').count(), 4);
      assert.equal(await page.getByRole('table', { name: 'Uncertain Variables and Scenarios' })
        .getByText('Unit price growth', { exact: true }).count(), 1);
      assert.equal(await page.getByRole('button', { name: 'Replace Economic Model' }).count(), 1);
      assert.deepEqual(await workspaceViews.getByRole('button').allTextContents(),
        ['Economic Model', 'Scenario Results', 'De-risking Analysis', 'Decision Advisor']);
      assert.deepEqual(await page.locator('.workspace-output > section > .workspace-panel-header h2').allTextContents(),
        ['Data & Model', 'Scenario Results', 'Sensitivity Analysis', 'De-risking Analysis', 'AI Management Advisor']);
      for (const control of [panel('Discover Insights'), panel('AI Management Advisor'), workspaceViews.getByRole('button', { name: 'Decision Advisor' })]) {
        assert.ok(await control.isVisible());
        assert.ok(await control.isDisabled());
      }
      assert.equal(await page.locator('.workspace-output').getByRole('group', { name: 'Workbook views' }).count(), 0);
      if (width === 1440) {
        const nav = await workspaceViews.boundingBox();
        const upload = await page.getByRole('button', { name: 'Replace Economic Model' }).boundingBox();
        const left = await page.locator('.configuration-panel').boundingBox();
        const right = await page.locator('.workspace-output > [data-workspace-panel=model]').boundingBox();
        assert.equal(nav.x, right.x);
        assert.equal(upload.x, left.x);
        assert.equal(left.y, right.y);
        assert.ok(Math.abs(upload.y - nav.y) < 10);
        if (output) await page.screenshot({ path: resolve(output, 'workspace-navigation.png') });
        if (output) {
          await page.mouse.move(0, 0);
          await page.locator('.workbench-top').screenshot({ path: resolve(output, 'project-export-toolbar.png') });
        }
      }
      assert.equal(await button('Edit Mappings').count(), 0);
      assert.equal(await button('Correct Model').count(), 0);
      assert.equal(await decisions.getByText('Output slot').count(), 0);
      if (output) await page.locator('.configuration-panel')
        .screenshot({ path: resolve(output, label + '-configuration.png') });
      if (output) await decisions.screenshot({ path: resolve(output, label + '-decision-variables.png') });
      if (output) await page.getByRole('table', { name: 'Objectives and Outputs' })
        .screenshot({ path: resolve(output, label + '-objectives.png') });
      assert.ok(await workspaceViews.getByRole('button', { name: 'Scenario Results', exact: true }).isDisabled());
      await editMappings();
      assert.equal(await page.locator('.mapped-workspace[data-active-panel="configuration"]').count(), 1);
      if (output && width === 1440) {
        await page.mouse.move(0, 0);
        await page.screenshot({ path: resolve(output, 'active-configuration.png'), fullPage: true });
      }
      const undoMapping = button('Undo mapping change');
      const configurationPanel = page.locator('.configuration-panel');
      const selectedTarget = configurationPanel.locator('[aria-selected="true"]');
      for (const [action, id, labelId] of [['Add variable', 'scenarios:5:1', 'scenarios:5:0'],
        ['Add decision variable', 'decisions:1:1', 'decisions:1:0'], ['Add output', 'outputs:3:1', 'outputs:3:0']]) {
        await button(action).click();
        assert.equal(await selectedTarget.getAttribute('data-mapping-id'), id);
        assert.equal(await selectedTarget.getAttribute('data-status'), 'Missing mapping');
        assert.equal(await selectedTarget.evaluate((node) => node === document.activeElement), true);
        if (output && width === 1440) {
          await page.mouse.move(0, 0);
          await selectedTarget.locator('xpath=ancestor::details')
            .screenshot({ path: resolve(output, action.toLowerCase().replaceAll(' ', '-') + '.png') });
        }
        const labelCell = configurationPanel.locator('[data-mapping-id="' + labelId + '"]');
        await labelCell.click();
        assert.equal(await selectedTarget.getAttribute('data-mapping-id'), labelId);
        await undoMapping.click();
      }
      await button('Add output').click();
      if (label === 'original') await page.getByLabel('Worksheet', { exact: true }).selectOption('Capital planning economic model');
      await page.locator('.sheet-grid [data-cell="C46"]').click();
      const related = page.getByRole('dialog', { name: /^Suggested mapping/ });
      await related.getByRole('button', { name: 'Accept suggestion', exact: true }).waitFor();
      await button('Decline suggestion').click();
      assert.match(await configurationPanel.locator('[data-mapping-id="outputs:3:1"]').innerText(), /C46/);
      assert.equal(await page.getByRole('radio', { checked: true }).count(), 0);
      await undoMapping.click();
      await undoMapping.click();
      if (label === 'second') {
        for (const [action, source, id] of [['Add variable', 'B16', 'scenarios:5:1'],
          ['Add decision variable', 'B18', 'decisions:1:1']]) {
          await button(action).click();
          await page.locator('.sheet-grid [data-cell="' + source + '"]').click();
          await related.getByRole('button', { name: 'Accept suggestion', exact: true }).waitFor();
          await button('Accept suggestion').click();
          assert.match(await configurationPanel.locator('[data-mapping-id="' + id + '"]').innerText(), new RegExp(source));
          for (let i = 0; i < 3; i++) await undoMapping.click();
        }
      }
      if (label === 'second') await button('Remove scenario Strong economy').click();
      await button('Add scenario').click();
      assert.equal(await selectedTarget.getAttribute('data-mapping-id'), label === 'second' ? 'scenarios:0:4' : 'scenarios:0:5');
      assert.equal(await selectedTarget.getAttribute('data-status'), 'Missing mapping');
      if (output && width === 1440) {
        await page.mouse.move(0, 0);
        await selectedTarget.locator('xpath=ancestor::details').screenshot({ path: resolve(output, 'add-scenario.png') });
      }
      if (label === 'second') {
        await page.locator('.sheet-grid [data-cell="D8"]').click();
        const suggestions = related.getByRole('checkbox', { name: /^Accept scenario assumption/ });
        assert.equal(await suggestions.count(), 4);
        await suggestions.last().uncheck();
        await button('Accept selected suggestions').click();
        assert.match(await configurationPanel.locator('[data-mapping-id="scenarios:1:4"]').innerText(), /D9/);
        assert.equal(await configurationPanel.locator('[data-mapping-id="scenarios:4:4"]').getAttribute('data-status'), 'Missing mapping');
        await undoMapping.click();
        await undoMapping.click();
      }
      await undoMapping.click();
      if (label === 'second') await undoMapping.click();
      assert.ok(await configurationPanel.locator('details > .table-wrap').evaluateAll((nodes) =>
        nodes.every((node) => node.scrollHeight <= node.clientHeight + 1)));
      await page.getByRole('radio', { name: 'Make Profit change primary' }).check();
      const radio = await page.getByRole('radio', { name: 'Make Profit change primary' }).boundingBox();
      assert.equal(radio.width, 17);
      assert.equal(radio.height, 17);
      if (output) await page.getByRole('table', { name: 'Objectives and Outputs' })
        .screenshot({ path: resolve(output, label + '-compact-primary.png') });
      await editMappings();
      await page.getByRole('button', { name: 'Confirm Configuration' }).click();
      if (!await page.getByText('Configuration confirmed').count())
        assert.fail(await page.getByRole('alert').allTextContents());
      assert.equal(await configurationPanelToggle.getAttribute('aria-expanded'), 'false');
      assert.equal(await modelPanelToggle.getAttribute('aria-expanded'), 'false');
      const resultsPanel = panel('Scenario Results');
      const results = page.locator('#scenario-results-content');
      const inputs = page.locator('#what-if-content');
      const sensitivity = page.locator('#sensitivity-content');
      const toggleSensitivity = panel('Sensitivity Analysis');
      const tornado = sensitivity.getByRole('region', { name: 'Tornado chart' });
      const curve = sensitivity.locator('.sensitivity-detail');
      const curvePoint = sensitivity.locator('.sensitivity-current');
      const whenRanked = async () => tornado.getByRole('button').first().waitFor();
      const sliders = inputs.getByRole('slider');
      const readInputs = () => sliders.evaluateAll((nodes) => nodes.map((node) => Number(node.value)));
      await assertConfirmedLayout();
      if (output) await page.screenshot({ path: resolve(output, label + '-post-confirmation.png'), fullPage: true });
      const advisorControl = workspaceViews.getByRole('button', { name: 'Decision Advisor' });
      const perspective = page.locator('#management-perspective-content');
      const discover = page.locator('#discover-insights-content');
      const businessContext = perspective.getByRole('textbox', { name: 'Strategic objectives or business context (optional)' });
      const generate = perspective.getByRole('button', { name: 'Generate AI Advice' });
      let requests = 0;
      await page.route('**/api/scenario/management-perspective', async (route) => {
        requests++;
        const payload = route.request().postDataJSON();
        assert.deepEqual(Object.keys(payload).sort(), ['businessContext', 'facts', 'selection']);
        assert.ok(payload.facts.outcomes.some((row) => row.original === 1224000));
        assert.equal(payload.facts.alternative, null);
        if (payload.businessContext) return route.fulfill({ status: 503, json: { error: 'AI unavailable. Retry when shared access is restored.' } });
        await new Promise((done) => setTimeout(done, 300));
        return route.fulfill({ json: { narrative: 'Browser test fixture. Review the demand signal before committing.\n\nKeep ownership of the decision with management.' } });
      });
      await advisorControl.click();
      const actions = perspective.getByRole('textbox', { name: 'Your Management Actions' });
      await actions.fill('Review customer commitments before changing capacity.');
      assert.equal(await generate.getAttribute('title'), 'Generate AI Advice');
      assert.equal(await advisorControl.getAttribute('aria-pressed'), 'true');
      assert.equal(await inputsPanel.getAttribute('aria-expanded'), 'true');
      assert.equal(await panel('AI Management Advisor').getAttribute('aria-expanded'), 'true');
      assert.equal(await page.getByText('AI-assisted', { exact: true }).count(), 0);
      assert.equal(await perspective.getByText('Connect analytical insights', { exact: false }).count(), 0);
      const questions = discover.locator('.advisor-question');
      assert.equal(await questions.count(), 3);
      assert.equal(await discover.locator('details, summary').count(), 0);
      assert.match(await questions.first().innerText(), /1\.2M|1\.5M/);
      for (let i = 0; i < 3; i++) {
        const question = questions.nth(i);
        if (output) await question.screenshot({ path: resolve(output, label + '-insight-' + (i + 1) + '.png') });
      }
      assert.match(await questions.nth(1).innerText(), /Sales demand growth/);
      assert.match(await questions.nth(2).innerText(), /improves the least favorable outcome/);
      assert.equal(requests, 0);
      if (output) await page.screenshot({ path: resolve(output, label + '-advisor-workspace.png'), fullPage: true });
      await generate.click();
      await perspective.getByRole('status').filter({ hasText: /Generating AI advice/ }).waitFor();
      assert.ok(await generate.isDisabled());
      await perspective.getByText(/Browser test fixture/).waitFor();
      await Promise.all([page.waitForResponse((response) => response.url().endsWith('/api/scenario/management-perspective')), generate.click()]);
      assert.equal(requests, 2);
      await businessContext.fill('Protect near-term liquidity.');
      await perspective.getByText(/reflects earlier inputs/).waitFor();
      assert.equal(requests, 2);
      await generate.click();
      await perspective.getByRole('alert').waitFor();
      assert.equal(requests, 3);
      assert.ok(await discover.isVisible());
      await panel('Discover Insights').click();
      assert.equal(await advisorControl.getAttribute('aria-pressed'), 'false');
      await advisorControl.click();
      assert.equal(await actions.inputValue(), 'Review customer commitments before changing capacity.');
      await panel('Discover Insights').click();
      await inputsPanel.click();
      await toggleSensitivity.click();
      assert.equal(await inputsPanel.getAttribute('aria-expanded'), 'false');
      assert.equal(await resultsPanel.getAttribute('aria-expanded'), 'false');
      assert.ok(await panel('De-risking Analysis').isVisible());
      if (output) await page.screenshot({ path: resolve(output, label + '-all-groups-collapsed.png'), fullPage: true });
      assert.ok((await resultsPanel.boundingBox()).height >= 44);
      assert.ok((await resultsPanel.locator('../..').boundingBox()).height <= 50);
      await decisionPanel.click();
      await page.locator('#decision-input-content').getByRole('slider').waitFor();
      assert.equal(await toggleSensitivity.getAttribute('aria-expanded'), 'false');
      await decisionPanel.click();
      await toggleSensitivity.click();
      assert.equal(await resultsPanel.getAttribute('aria-expanded'), 'false');
      await resultsPanel.click();
      const currentOutputs = () => results.locator('output[data-value]').evaluateAll((items) =>
        items.map((item) => Number(item.dataset.value)));
      assert.equal((await currentOutputs())[0], 1224000);
      assert.equal(await inputs.getByRole('spinbutton').count(), 0);
      assert.equal(await results.getByRole('slider').count(), 0);
      assert.equal(await sensitivity.locator('input, select').count(), 0);
      assert.equal(await inputs.locator('.scenario-legend li').count(), 4);
      assert.equal(await results.locator('.scenario-legend').count(), 1);
      assert.equal(await results.locator('.scenario-legend li').count(), 4);
      assert.equal(await inputs.getByRole('button').count(), 1);
      assert.equal(await results.locator('.what-if-axis').count(), 0);
      await whenRanked();
      const confirmedValues = await readInputs();
      assert.deepEqual(confirmedValues, [.06, .02, .02, .02]);
      assert.equal(await sliders.first().getAttribute('aria-valuetext'), '6.0%');
      const primary = results.locator('[data-primary="true"]');
      const markerX = (scope, i) => scope.nth(i).getAttribute('data-plot-x').then(Number);
      const modelControl = workspaceViews.getByRole('button', { name: 'Economic Model', exact: true });
      const resultsControl = workspaceViews.getByRole('button', { name: 'Scenario Results', exact: true });
      const color = (control) => control.evaluate((node) => getComputedStyle(node).backgroundColor);
      assert.equal(await color(modelControl), 'rgb(255, 255, 255)');
      assert.equal(await color(resultsControl), 'rgb(221, 240, 231)');
      await resultsControl.click();
      assert.equal(await resultsPanel.getAttribute('aria-expanded'), 'false');
      assert.equal(await color(resultsControl), 'rgb(255, 255, 255)');
      await resultsPanel.click();
      await toggleSensitivity.click();
      assert.equal(await color(resultsControl), 'rgb(221, 240, 231)');
      assert.equal(await primary.locator('.what-if-track').getAttribute('data-reference'), '1224000');
      assert.match(await primary.locator('output').innerText(), /\$1\.2M/);
      assert.match(await primary.locator('output').getAttribute('title'), /1224000/);
      const ranks = await tornado.locator('.tornado-row').evaluateAll((rows) => rows.map((row) => Number(row.dataset.spread)));
      assert.deepEqual(ranks, [...ranks].sort((a, b) => b - a));
      assert.equal(await tornado.locator('.tornado-row').first().getAttribute('aria-pressed'), 'true');
      const demandMarkers = curve.locator('.sensitivity-scenario');
      assert.ok(Math.abs((await markerX(demandMarkers, 0) - await markerX(demandMarkers, 1)) /
        (await markerX(demandMarkers, 2) - await markerX(demandMarkers, 1)) - 2 / 3) < 1e-8);
      const plateau = await curve.locator('.sensitivity-curve-line').evaluateAll((segments) => segments
        .filter((line) => Number(line.dataset.start) >= .06 && Number(line.dataset.end) <= .08)
        .map((line) => Number(line.getAttribute('y1')) - Number(line.getAttribute('y2'))));
      assert.ok(plateau.length > 0 && plateau.every((delta) => Math.abs(delta) < 1e-7));
      assert.equal(await curve.locator('.sensitivity-curve-line').evaluateAll((segments) => segments
        .filter((line) => Number(line.dataset.start) >= .06 && line.getAttribute('stroke') !== '#68A88F').length), 0);
      const comparableWidths = async () => {
        const barWidth = (await primary.locator('.what-if-track').boundingBox()).width;
        const tornadoWidth = (await tornado.locator('.tornado-track').first().boundingBox()).width;
        assert.ok(tornadoWidth <= barWidth + 2 && tornadoWidth > barWidth * .67);
        assert.ok(Number(await curve.locator('svg').getAttribute('data-plot-width')) > barWidth * .74);
        const row = tornado.locator('.tornado-row').first();
        assert.ok((await row.locator('.tornado-label').boundingBox()).y < (await row.locator('.tornado-track').boundingBox()).y);
      };
      await comparableWidths();
      const readTornado = () => tornado.locator('.tornado-row').evaluateAll((rows) => rows.map((row) => ({
        variable: row.dataset.variable, min: row.dataset.min, max: row.dataset.max,
        bars: row.querySelector('.tornado-track').innerHTML,
      })));
      const staticRanges = await readTornado();
      const staticBaseline = Number(await tornado.getAttribute('data-baseline'));
      assert.equal(staticBaseline, 1224000);
      assert.equal(await tornado.locator('.tornado-row').first().evaluate((node) => getComputedStyle(node).borderTopWidth), '0px');
      assert.ok(Math.abs((await tornado.boundingBox()).width - (await curve.boundingBox()).width) < 1);
      for (const index of [0, 1, 2]) {
        const swatch = async (scope) => scope.locator('[data-scenario="' + index + '"]').first()
          .evaluate((node) => node.style.getPropertyValue('--scenario-color'));
        assert.equal(await swatch(inputs), await swatch(results));
      }
      assert.equal(await sliders.count(), 4);
      const expectedMarker = inputs.locator('.what-if-line').first().locator('.what-if-reference[data-value="0.06"]');
      assert.ok(Math.abs(await expectedMarker.evaluate((node) => parseFloat(node.style.left)) - 200 / 3) < .001);
      if (width === 1440) {
        const inputBox = await inputsPanel.boundingBox(), resultBox = await resultsPanel.boundingBox();
        assert.ok(inputBox.x < resultBox.x);
        assert.equal(inputBox.y, resultBox.y);
        const sizing = page.getByRole('separator', { name: 'Resize workspace panels' });
        const chartWidth = (await tornado.boundingBox()).width;
        await sizing.press('ArrowRight');
        assert.ok((await tornado.boundingBox()).width < chartWidth);
        assert.ok(Math.abs((await tornado.boundingBox()).width - (await curve.boundingBox()).width) < 1);
        await comparableWidths();
        await sizing.press('ArrowLeft');
      }
      if (output) {
        await page.evaluate(() => document.activeElement?.blur());
        await page.mouse.move(0, 0);
        await page.screenshot({ path: resolve(output, label + '-analysis-workspace.png'), fullPage: true });
        await primary.screenshot({ path: resolve(output, label + '-primary-results.png') });
        await curve.screenshot({ path: resolve(output, label + '-green-plateau.png') });
        await tornado.screenshot({ path: resolve(output, label + '-tornado-before.png') });
        await workspaceViews.screenshot({ path: resolve(output, label + '-toolbar-visibility.png') });
      }
      const fixed = await results.locator('.what-if-reference').evaluateAll((items) => items.map((node) => ({
        value: node.dataset.value, title: node.title,
      })));
      const cases = excelCases?.[label] ?? [
        { inputs: [.07, .02, .02, .02] }, { inputs: [.07, .035, .015, .025] }, { inputs: [.02, .01, .01, .01] },
      ];
      for (const [index, sample] of cases.entries()) {
        for (const [i, value] of sample.inputs.entries()) await sliders.nth(i).fill(String(value));
        const actualInputs = await readInputs();
        assert.deepEqual(actualInputs, sample.inputs);
        const actual = await currentOutputs();
        if (sample.outputs) sample.outputs.forEach((expected, i) =>
          assert.ok(Math.abs(actual[i] - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-10),
            label + ' Excel what-if ' + index + ', output ' + i + ': ' + actual[i] + ' vs ' + expected));
        if (index === 1) {
          assert.notEqual(actual[0], 1224000);
          assert.equal(await sliders.nth(1).getAttribute('aria-valuetext'), '3.5%');
          assert.equal(await curve.getAttribute('data-selected'), 'Fixed cost price growth');
          assert.equal(Number(await curvePoint.getAttribute('data-value')), actual[0]);
          if (output) await curve.screenshot({ path: resolve(output, label + '-auto-selected-fixed-cost.png') });
          await whenRanked();
          assert.equal(Number(await tornado.getAttribute('data-baseline')), staticBaseline);
          assert.deepEqual(await readTornado(), staticRanges);
          await tornado.getByRole('button', { name: /Sales demand growth/ }).click();
          assert.equal(await curve.getAttribute('data-selected'), 'Sales demand growth');
          assert.deepEqual(await readInputs(), actualInputs);
          assert.equal(await inputs.locator('.what-if-line[data-selected="true"] h3').innerText(), 'Sales demand growth');
          assert.ok(await curve.locator('.sensitivity-crossing').count() > 0);
          assert.match(await curve.locator('.sensitivity-trial text').textContent(), /7\.0%, \$1\.4M/);
          if (output) {
            await page.mouse.move(0, 0);
            await tornado.screenshot({ path: resolve(output, label + '-tornado-after.png') });
            await curve.screenshot({ path: resolve(output, label + '-sensitivity-curve.png') });
            await sensitivity.screenshot({ path: resolve(output, label + '-equal-width-charts.png') });
          }
          await sliders.nth(1).fill('0.034');
          assert.equal(await curve.getAttribute('data-selected'), 'Unit price growth');
          assert.equal(await inputs.locator('.what-if-line[data-selected="true"] h3').innerText(), 'Unit price growth');
          assert.ok(await curve.locator('[stroke="#D58E8E"]').count() > 0);
          assert.ok(await curve.locator('[stroke="#68A88F"]').count() > 0);
          if (output) await curve.screenshot({ path: resolve(output, label + '-auto-selected-price.png') });
          await sliders.nth(1).fill('0.035');
          assert.deepEqual(await currentOutputs(), actual);
          if (output) await page.screenshot({ path: resolve(output, label + '-dynamic-outcome.png'), fullPage: true });
          await toggleSensitivity.click();
          assert.equal(await toggleSensitivity.getAttribute('aria-expanded'), 'false');
          assert.equal(await resultsPanel.getAttribute('aria-expanded'), 'true');
          await toggleSensitivity.click();
          await inputsPanel.click();
          assert.equal(await inputsPanel.getAttribute('aria-expanded'), 'false');
          assert.equal(await resultsPanel.getAttribute('aria-expanded'), 'false');
          await inputsPanel.click();
          await resultsPanel.click();
          assert.equal(await resultsPanel.getAttribute('aria-expanded'), 'false');
          await resultsPanel.click();
          assert.deepEqual(await currentOutputs(), actual);
        }
      }
      assert.deepEqual(await results.locator('.what-if-reference').evaluateAll((items) => items.map((node) => ({
        value: node.dataset.value, title: node.title,
      }))), fixed);
      assert.equal(await results.locator('.what-if-zero').count(), 0);
      await button('Reset exploration').click();
      assert.deepEqual(await readInputs(), confirmedValues);
      await sliders.first().press('ArrowRight');
      assert.ok(Number(await sliders.first().inputValue()) > .06);
      await button('Reset exploration').click();
      assert.equal(Number(await sliders.first().inputValue()), .06);
      const slider = await sliders.first().boundingBox();
      await page.mouse.move(slider.x + slider.width * .66, slider.y + slider.height / 2);
      await page.mouse.down();
      await page.mouse.move(slider.x + slider.width * .80, slider.y + slider.height / 2, { steps: 6 });
      await page.mouse.up();
      assert.ok(Number(await sliders.first().inputValue()) > .06);
      await button('Reset exploration').click();
      const decisionControl = workspaceViews.getByRole('button', { name: 'De-risking Analysis', exact: true });
      const savedCurve = await curvePoint.getAttribute('data-value');
      assert.equal(await decisionControl.getAttribute('aria-pressed'), 'false');
      const decisionInputs = page.locator('#decision-input-content');
      const decisionResults = page.locator('#decision-results-content');
      await decisionControl.click();
      for (const name of ['What-If Analysis', 'Scenario Results', 'Sensitivity Analysis']) {
        assert.equal(await panel(name).getAttribute('aria-expanded'), 'true');
      }
      await resultsControl.click();
      assert.equal(await panel('De-risking Analysis').getAttribute('aria-expanded'), 'true');
      await panel('De-risking Analysis').click();
      assert.equal(await decisionControl.getAttribute('aria-pressed'), 'false');
      assert.equal(await decisionPanel.getAttribute('aria-expanded'), 'false');
      await panel('De-risking Analysis').click();
      assert.equal(await panel('De-risking Analysis — Decision Alternatives').getAttribute('aria-expanded'), 'true');
      assert.equal(await decisionInputs.locator('.critical-uncertainty').count(), 0);
      assert.equal(await decisionResults.locator('.comparison-heading .sensitivity-variable').textContent(), 'Sales demand growth');
      assert.equal(await decisionInputs.getByRole('combobox').count(), 0);
      const machineTrial = decisionInputs.getByRole('slider');
      const minDecision = decisionInputs.getByRole('spinbutton', { name: /Minimum/ });
      const maxDecision = decisionInputs.getByRole('spinbutton', { name: /Maximum/ });
      assert.equal(await minDecision.inputValue(), '2');
      assert.equal(await maxDecision.inputValue(), '6');
      assert.equal(await machineTrial.getAttribute('aria-valuenow'), '4');
      assert.equal(await decisionInputs.getByRole('spinbutton').count(), 2);
      assert.equal(await decisionInputs.getByRole('button', { name: /Adjust increment/ }).count(), 0);
      assert.equal(await decisionInputs.locator('.decision-dial-heading .decision-legend').count(), 1);
      await minDecision.fill('8');
      await minDecision.press('Enter');
      assert.equal(await minDecision.getAttribute('aria-invalid'), 'true');
      assert.equal(await machineTrial.getAttribute('aria-valuemin'), '2');
      await minDecision.fill('5');
      await minDecision.press('Enter');
      assert.equal(await machineTrial.getAttribute('aria-valuenow'), '5');
      assert.equal(await decisionInputs.locator('.decision-original').count(), 0);
      await button('Reset alternative decision').click();
      assert.equal(await machineTrial.getAttribute('aria-valuenow'), '4');
      assert.equal(await machineTrial.getAttribute('aria-valuemin'), '4');
      await minDecision.fill('2');
      await minDecision.press('Enter');
      const [dialX, dialY, dialWidth, dialHeight] = (await machineTrial.getAttribute('viewBox')).split(' ').map(Number);
      const dialBox = await machineTrial.boundingBox();
      if (width === 1440) assert.ok(Math.abs(dialBox.width / 280 - 1.5) < .01);
      else assert.ok(dialBox.width < width);
      for (const [endpoint, x] of [[minDecision, 68], [maxDecision, 212]]) {
        const box = await endpoint.boundingBox();
        assert.ok(Math.abs(box.x + box.width / 2 - (dialBox.x + dialBox.width * (x - dialX) / dialWidth)) < 1);
        assert.ok(Math.abs(box.y + box.height / 2 - (dialBox.y + dialBox.height * (153 - dialY) / dialHeight)) < 1);
      }
      const square = machineTrial.locator('.decision-original-marker');
      assert.equal(Number(await square.getAttribute('x')) + 4, 140);
      assert.deepEqual(await machineTrial.locator('.decision-dial-ticks line').evaluateAll((ticks) =>
        ticks.map((tick) => Number(tick.dataset.value))), [2, 3, 4, 5, 6]);
      const originalLabel = machineTrial.locator('.decision-dial-original-value');
      const alternativeLabel = machineTrial.locator('.decision-dial-alternative-value');
      const assertPointerAlignment = async () => {
        const arm = machineTrial.locator('.decision-dial-pointer line');
        const pivot = machineTrial.locator('.decision-dial-pivot');
        const pointer = machineTrial.locator('.decision-dial-marker');
        assert.equal(await arm.count(), 1);
        const [x, y, endX, endY, labelX, labelY] = await Promise.all([
          arm.getAttribute('x1'), arm.getAttribute('y1'), arm.getAttribute('x2'), arm.getAttribute('y2'),
          alternativeLabel.getAttribute('x'), alternativeLabel.getAttribute('y'),
        ]).then((values) => values.map(Number));
        assert.equal(x, Number(await pivot.getAttribute('cx')));
        assert.equal(y, Number(await pivot.getAttribute('cy')));
        assert.ok(Math.hypot(endX - x, endY - y) < 70);
        assert.equal(endX, Number(await pointer.getAttribute('cx')));
        assert.equal(endY, Number(await pointer.getAttribute('cy')));
        assert.ok(Math.abs((endX - x) * (labelY - y) - (endY - y) * (labelX - x)) < 1e-6);
      };
      assert.equal(await originalLabel.textContent(), '4');
      assert.equal(await alternativeLabel.count(), 0);
      assert.equal(await machineTrial.locator('.decision-dial-marker').count(), 0);
      assert.equal(await machineTrial.locator('.decision-dial-pointer line').count(), 1);
      const assertLabelClearance = async () => {
        const originalBox = await originalLabel.boundingBox();
        const alternativeBox = await alternativeLabel.boundingBox();
        assert.ok(originalBox.y > alternativeBox.y + alternativeBox.height ||
          alternativeBox.y > originalBox.y + originalBox.height ||
          originalBox.x > alternativeBox.x + alternativeBox.width ||
          alternativeBox.x > originalBox.x + originalBox.width);
      };
      if (output) await decisionInputs.locator('..').screenshot({ path: resolve(output, label + '-dial-equal-values.png') });
      await decisionInputs.getByRole('button', { name: /Decrease/ }).click();
      assert.equal(await machineTrial.getAttribute('aria-valuenow'), '3');
      assert.equal(await alternativeLabel.textContent(), '3');
      await assertPointerAlignment();
      await assertLabelClearance();
      await decisionInputs.getByRole('button', { name: /Increase/ }).click();
      assert.equal(await machineTrial.getAttribute('aria-valuenow'), '4');
      await machineTrial.scrollIntoViewIfNeeded();
      const pointerBox = await machineTrial.boundingBox();
      const moveDial = (x, y) => page.mouse.move(pointerBox.x + pointerBox.width * (x - dialX) / dialWidth,
        pointerBox.y + pointerBox.height * (y - dialY) / dialHeight);
      await moveDial(92, 80);
      await page.mouse.down();
      assert.equal(await machineTrial.getAttribute('aria-valuenow'), '3');
      await moveDial(188, 80);
      await page.mouse.up();
      assert.equal(await machineTrial.getAttribute('aria-valuenow'), '5');
      await assertPointerAlignment();
      if (width === 1440) {
        const split = page.getByRole('separator', { name: 'Resize workspace panels' });
        for (let i = 0; i < 7; i++) await split.press('ArrowLeft');
        assert.ok((await machineTrial.boundingBox()).width < dialBox.width);
        for (let i = 0; i < 7; i++) await split.press('ArrowRight');
        assert.equal((await machineTrial.boundingBox()).width, dialBox.width);
      }
      if (output) {
        await page.evaluate(() => document.activeElement?.blur());
        await decisionInputs.locator('..').screenshot({ path: resolve(output, label + '-completed-dial.png') });
      }
      assert.equal(Number(await square.getAttribute('x')) + 4, 140);
      await button('Reset alternative decision').click();
      const savedOutcomes = await currentOutputs();
      const savedAssumptions = await readInputs();
      const originalDecision = decisionResults.locator('.decision-comparison [data-decision="Original Decision"]');
      const alternativeDecision = decisionResults.locator('.decision-comparison [data-decision="Alternative Decision"]');
      const scenarioComparison = decisionResults.getByRole('region', { name: 'Scenario Comparison' });
      const scenarioValues = async (name) => JSON.parse(await scenarioComparison.locator('[data-decision="' + name + '"]')
        .getAttribute('data-outcomes'));
      const fixedScenarioValues = (await primary.locator('.what-if-reference').evaluateAll((nodes) =>
        nodes.map((node) => Number(node.dataset.value)))).sort((a, b) => a - b);
      const exactOriginalScenarios = await scenarioValues('Original Decision');
      assert.deepEqual([...exactOriginalScenarios].sort((a, b) => a - b), fixedScenarioValues);
      assert.equal(await scenarioComparison.locator('.scenario-legend').count(), 1);
      assert.equal(await scenarioComparison.getByText('Trial', { exact: true }).count(), 0);
      assert.equal(await scenarioComparison.locator('.what-if-current').count(), 0);
      const originalSamples = await originalDecision.getAttribute('data-samples');
      assert.equal(await alternativeDecision.count(), 0);
      assert.equal(await scenarioComparison.locator('.comparison-scenario-row').count(), 2);
      assert.ok(await decisionResults.getByText('Original and Alternative Decisions coincide.').isVisible());
      if (output) await decisionResults.screenshot({ path: resolve(output, label + '-matching-decisions.png') });
      await machineTrial.press('ArrowLeft');
      await machineTrial.press('ArrowLeft');
      assert.equal(await machineTrial.getAttribute('aria-valuenow'), '2');
      await alternativeDecision.waitFor();
      assert.equal(await originalDecision.getAttribute('data-samples'), originalSamples);
      assert.equal(await originalDecision.getAttribute('stroke-dasharray'), '6 4');
      assert.equal(await alternativeDecision.getAttribute('stroke-dasharray'), null);
      const alternativeSamples = JSON.parse(await alternativeDecision.getAttribute('data-samples'));
      const comparisonChart = decisionResults.getByRole('img', { name: 'Sensitivity Curve Comparison' });
      const allPoints = [...JSON.parse(originalSamples), ...alternativeSamples].map(({ y }) => y);
      assert.ok(Number(await comparisonChart.getAttribute('data-y-min')) < Math.min(0, ...allPoints));
      assert.ok(Number(await comparisonChart.getAttribute('data-y-max')) > Math.max(0, ...allPoints));
      const comparisonHeading = decisionResults.getByRole('heading', { name: 'Sensitivity Curve Comparison' });
      await comparisonHeading.focus();
      assert.ok(await decisionResults.getByRole('tooltip', { name: /Other uncertainties held at baseline values/ }).isVisible());
      const exactAlternativeScenarios = await scenarioValues('Alternative Decision');
      const scenarioRows = scenarioComparison.locator('.comparison-scenario-row');
      for (const row of await scenarioRows.all()) {
        const [low, high] = await scenarioComparison.evaluate((node) => [Number(node.dataset.min), Number(node.dataset.max)]);
        for (const marker of await row.locator('.what-if-reference').all()) {
          const [percent, value] = await marker.evaluate((node) => [parseFloat(node.style.left), Number(node.dataset.value)]);
          assert.ok(Math.abs(percent - 100 * (value - low) / (high - low)) < .0002);
        }
      }
      assert.deepEqual(JSON.parse(originalSamples).map(({ x }) => x), alternativeSamples.map(({ x }) => x));
      for (const sample of decisionCases[label] ?? []) {
        const series = sample.machines === 4 ? JSON.parse(originalSamples) : alternativeSamples;
        assert.deepEqual(sample.machines === 4 ? exactOriginalScenarios : exactAlternativeScenarios, sample.scenarios);
        for (const { x, y } of sample.points) {
          const actual = series.find((point) => Math.abs(point.x - x) < 1e-12)?.y;
          assert.ok(Math.abs(actual - y) < 1e-5, label + ' Excel decision sample ' + x + ': ' + actual + ' vs ' + y);
        }
      }
      assert.deepEqual(await currentOutputs(), savedOutcomes);
      assert.deepEqual(await readInputs(), savedAssumptions);
      assert.equal(await decisionResults.getByRole('slider').count(), 0);
      assert.equal(await decisionResults.getByText('Economic exposure change', { exact: true }).count(), 0);
      if (output) {
        await page.evaluate(() => document.activeElement?.blur());
        await page.mouse.move(0, 0);
        await decisionInputs.locator('..').screenshot({ path: resolve(output, label + '-decision-alternatives.png') });
        await decisionInputs.locator('.decision-dial').screenshot({ path: resolve(output, label + '-editable-range.png') });
        await scenarioComparison.screenshot({ path: resolve(output, label + '-scenario-comparison.png') });
        await decisionResults.locator('.decision-comparison').screenshot({ path: resolve(output, label + '-curve-comparison.png') });
        await page.screenshot({ path: resolve(output, label + '-de-risking-workspace.png'), fullPage: true });
        if (width === 1440) {
          await page.setViewportSize({ width: 1024, height: 900 });
          await page.screenshot({ path: resolve(output, label + '-de-risking-narrow.png'), fullPage: true });
          await page.setViewportSize({ width, height: 900 });
        }
      }
      await resultsControl.click();
      assert.equal(await decisionPanel.getAttribute('aria-expanded'), 'true');
      if (output) await page.screenshot({ path: resolve(output, label + '-multiple-groups-open.png'), fullPage: true });
      assert.equal(await curvePoint.getAttribute('data-value'), savedCurve);
      assert.deepEqual(await readTornado(), staticRanges);
      await page.getByLabel(/Sales demand growth slider/).fill('0.08');
      await sensitivity.getByRole('img', { name: /Sensitivity curve for Sales demand growth/ }).waitFor();
      assert.equal(Number(await sliders.first().inputValue()), .08);
      assert.equal(await decisionResults.locator('.comparison-heading .sensitivity-variable').textContent(), 'Sales demand growth');
      assert.equal(await alternativeDecision.getAttribute('data-samples'), JSON.stringify(alternativeSamples));
      assert.deepEqual(await scenarioValues('Alternative Decision'), exactAlternativeScenarios);
      const priorAlternative = await machineTrial.getAttribute('aria-valuenow');
      await editMappings();
      await button('Confirm Configuration').click();
      await assertConfirmedLayout();
      assert.equal(Number(await sliders.first().inputValue()), .08);
      await decisionPanel.click();
      assert.equal(await machineTrial.getAttribute('aria-valuenow'), priorAlternative);
      await decisionPanel.click();
      await page.getByRole('button', { name: 'Reset exploration' }).click();
      assert.equal(Number(await page.getByLabel(/Sales demand growth slider/).inputValue()), 0.06);
      await page.getByRole('button', { name: 'Economic Model', exact: true }).click();
      if (label === 'original') await page.getByLabel('Worksheet', { exact: true }).selectOption('Capital planning economic model');
      await Promise.all([page.waitForEvent('download'), button('Save Project (.json)').click()]);
      await page.getByRole('cell', { name: /^C35 / }).click();
      assert.equal(await activePanel(), 'model');
      assert.equal(await page.getByLabel("Formula / value").getAttribute('readonly'), null);
      await page.getByText('Project download started').waitFor();
      const modelScroll = page.getByRole('region', { name: 'Worksheet cells' });
      const scrollBefore = await modelScroll.evaluate((node) => node.scrollTop);
      await modelPanelToggle.click();
      assert.equal(await modelPanelToggle.getAttribute('aria-expanded'), 'false');
      await modelPanelToggle.click();
      assert.equal(await modelScroll.evaluate((node) => node.scrollTop), scrollBefore);
      assert.equal(await page.getByLabel('Selected cell').textContent(), 'C35');
      await editMappings();
      assert.equal(await activePanel(), 'configuration');
      assert.equal(await page.getByLabel('Formula / value').getAttribute('readonly'), '');
      assert.ok(await analysisExport.isEnabled());
      await page.getByRole('heading', { name: 'Scenario Analysis Coach', exact: true, level: 1 }).click();
      assert.equal(await activePanel(), null);
      await page.getByText('Project download started').waitFor();
      const divider = page.getByRole('separator', { name: 'Resize workspace panels' });
      let priorSplit = '50';
      if (width === 1440) {
        assert.equal(await divider.getAttribute('aria-valuenow'), priorSplit);
        await divider.scrollIntoViewIfNeeded();
        const box = await divider.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + 45);
        await page.mouse.down(); await page.mouse.move(box.x + 64, box.y + 45); await page.mouse.up();
        priorSplit = await divider.getAttribute('aria-valuenow');
        assert.ok(Number(priorSplit) > 50);
        const resizedNav = await workspaceViews.boundingBox();
        const resizedRight = await page.locator('.workspace-output > [data-workspace-panel=model]').boundingBox();
        assert.equal(resizedNav.x, resizedRight.x);
        assert.equal((await page.locator('.configuration-panel').boundingBox()).y, resizedRight.y);
        const column = page.getByRole('separator', { name: 'Resize column A' });
        const initialWidth = Number(await column.getAttribute('aria-valuenow'));
        await column.scrollIntoViewIfNeeded();
        const handle = await column.boundingBox();
        await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
        await page.mouse.down();
        await page.mouse.move(handle.x + handle.width / 2 + 45, handle.y + handle.height / 2, { steps: 5 });
        await page.mouse.up();
        assert.equal(Number(await column.getAttribute('aria-valuenow')), initialWidth + 45);
        assert.equal(await divider.getAttribute('aria-valuenow'), priorSplit);
        const worksheet = page.getByRole('region', { name: 'Worksheet cells' });
        const scroll = await worksheet.evaluate((element) => {
          element.scrollLeft = 100;
          element.scrollTop = 40;
          return [element.scrollLeft, element.scrollTop];
        });
        assert.ok(scroll[0] > 0 && scroll[1] > 0);
        if (output) await page.screenshot({ path: resolve(output, label + '-column-resize.png') });
      }
      await page.locator('.sheet-grid td[data-cell="B47"]').click();
      assert.equal(await activePanel(), 'model');
      assert.ok(await button('Confirm Configuration').isEnabled());
      if (width === 1440) assert.equal(await divider.getAttribute('aria-valuenow'), priorSplit);
      await page.getByLabel('Formula / value').fill('Revised profit label');
      await editMappings();
      assert.equal(await activePanel(), 'configuration');
      assert.ok(await button('Confirm Configuration').isDisabled());
      assert.ok(await button('Save Project (.json)').isDisabled());
      assert.ok(await modelControl.isDisabled());
      assert.equal(await configurationPanelToggle.getAttribute('aria-expanded'), 'true');
      assert.equal(await modelPanelToggle.getAttribute('aria-expanded'), 'true');
      await page.getByLabel('Formula / value').click();
      assert.equal(await activePanel(), 'model');
      assert.equal(await page.getByLabel('Formula / value').inputValue(), 'Revised profit label');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('table', { name: 'Objectives and Outputs' })
        .getByRole('rowheader', { name: /^Output label 1: Revised profit label/ }).waitFor();
      await page.getByRole('button', { name: 'Undo model correction' }).click();
      await page.getByRole('cell', { name: /^C35 / }).click();
      if (output) await page.screenshot({ path: resolve(output, label + '-expanded-correction.png') });
      await page.getByLabel('Formula / value').fill('=NOT_SUPPORTED(1)');
      await page.getByRole('button', { name: 'Confirm Model Corrections' }).click();
      await page.locator('.model-confirm [role="alert"]').waitFor();
      assert.equal(await activePanel(), 'model');
      await page.keyboard.press('Escape');
      await page.getByLabel("Formula / value").fill('=B35*1.02+1000');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      assert.equal(await page.getByText(/Analysis is stale/).count(), 0);
      await page.getByRole('button', { name: 'Undo model correction' }).click();
      assert.equal(await page.getByText(/Analysis is stale/).count(), 0);
      await page.getByLabel('Formula / value').fill('=B35*1.02+2000');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await editMappings();
      await page.getByRole('button', { name: 'Discard corrections' }).click();
      await page.getByRole('cell', { name: /^C35 4,080,000/ }).waitFor();
      await page.getByLabel('Formula / value').click();
      await page.getByLabel("Formula / value").fill('=B35*1.02+10000');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('cell', { name: /^C35 4,090,000/ }).waitFor();
      await page.getByRole('cell', { name: 'A1', exact: true }).click();
      await page.getByLabel("Formula / value").fill('V0.3 export validation');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('cell', { name: /^A1 V0.3 export validation/ }).waitFor();
      assert.ok(await workspaceViews.getByRole('button', { name: 'Scenario Results', exact: true }).isDisabled());
      assert.ok(await page.getByRole('button', { name: 'Save Project (.json)' }).isDisabled());
      await editMappings();
      assert.equal(await activePanel(), 'configuration');
      await page.getByLabel('Formula / value').click();
      await page.getByRole('button', { name: 'Confirm Model Corrections' }).click();
      await results.locator('output[data-value="1224200"]').waitFor({ state: 'attached' });
      assert.ok(await analysisExport.isEnabled());
      assert.equal(await decisionPanel.getAttribute('aria-expanded'), 'false');
      assert.equal(await modelPanelToggle.getAttribute('aria-expanded'), 'true');
      await decisionPanel.click();
      assert.equal(await machineTrial.getAttribute('aria-valuenow'), '4');
      await decisionPanel.click();
      assert.ok(await modelExport.isEnabled());
      await page.getByText('Configuration confirmed').waitFor({ state: 'attached' });
      if (width === 1440) assert.equal(await divider.getAttribute('aria-valuenow'), priorSplit);
      if (output) await page.screenshot({ path: resolve(output, label + '-restored-workspace.png') });
      assert.equal(await button('Refresh analysis').count(), 0);

      for (const [control, suffix] of [['Export Economic Model (.xlsx)', 'model'], ['Export Complete Analysis (.xlsx)', 'analysis']]) {
        const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: control }).click()]);
        const parts = unzipSync(await readFile(await download.path()));
        const manifest = strFromU8(parts['xl/workbook.xml']);
        assert.equal(manifest.includes('Scenario Results'), suffix === 'analysis');
        assert.equal(manifest.includes('Sensitivity Analysis'), suffix === 'analysis');
        assert.equal(manifest.includes('Management Actions'), suffix === 'analysis');
        const actionSheet = Object.entries(parts).find(([name, part]) =>
          name.startsWith('xl/worksheets/scenario-report-') && strFromU8(part).includes('Your Management Actions'));
        if (suffix === 'analysis') assert.match(strFromU8(actionSheet[1]), /Review customer commitments before changing capacity/);
        else assert.equal(actionSheet, undefined);
        if (output) await download.saveAs(resolve(output, label + '-' + suffix + '.xlsx'));
      }
      const [project] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Project (.json)' }).click()]);
      const bytes = await readFile(await project.path());
      const payload = JSON.parse(bytes);
      assert.equal(payload.version, 3);
      assert.equal(payload.workspace.confirmed, true);
      assert.deepEqual(Buffer.from(payload.file.data, 'base64'), await readFile(filename));
      assert.equal(payload.workspace.edits.length, 2);
      assert.equal(payload.workspace.managementActions, 'Review customer commitments before changing capacity.');
      await page.getByRole('button', { name: 'New Project' }).click();
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open Project (.json)' }).click()]);
      await chooser.setFiles({ name: 'workspace.json', mimeType: 'application/json', buffer: bytes });
      await page.getByText('Project opened').waitFor();
      await page.getByText('Configuration confirmed').waitFor({ state: 'attached' });
      await advisorControl.click();
      assert.equal(await actions.inputValue(), payload.workspace.managementActions);
      assert.equal((await currentOutputs())[0], 1224200);

      const configuration = page.locator('.configuration-panel');
      await editMappings();
      assert.equal(await decisions.getByRole('button', { name: /Remove decision variable/ }).count(), 1);
      if (output) await configuration.screenshot({ path: resolve(output, label + '-configuration-edit.png') });
      const objective = page.getByRole('table', { name: 'Objectives and Outputs' }).locator('tbody tr').first();
      await page.getByRole('button', { name: 'Remove output Profit change' }).click();
      assert.equal(await page.getByRole('radio', { checked: true }).count(), 0);
      await page.getByRole('button', { name: 'Confirm Configuration' }).click();
      await page.getByRole('alert').filter({ hasText: 'Select a valid primary objective' }).waitFor();
      if (output) await configuration.screenshot({ path: resolve(output, label + '-primary-objective.png') });
      await page.getByRole('button', { name: 'Undo mapping change' }).click();
      assert.equal(await page.getByRole('combobox', { name: 'Primary objective direction' }).count(), 0);
      await page.getByRole('radio', { name: 'Make Annual revenue primary' }).click();
      await objective.getByRole('cell', { name: /^Map output cell: C19/ }).waitFor();
      assert.equal(await page.getByRole('radio', { checked: true }).count(), 1);
      if (output) await configuration.screenshot({ path: resolve(output, label + '-primary-selected.png') });
      await page.getByRole('button', { name: 'Undo mapping change' }).click();
      await objective.getByRole('cell', { name: /^Map output cell: C47/ }).click();
      assert.equal(await objective.locator('td[data-range]').count(), 1);
      if (output) await configuration.screenshot({ path: resolve(output, label + '-single-selection.png') });
      if (label === 'original') await page.getByLabel('Worksheet', { exact: true }).selectOption('Capital planning economic model');
      await page.getByRole('cell', { name: /^C38 / }).click();
      await related.getByText('Suggested mapping', { exact: true }).waitFor();
      assert.equal(await related.locator('table, input[type="checkbox"]').count(), 0);
      assert.ok(await related.locator('.mapping-preview-body').evaluate((node) => node.scrollHeight <= node.clientHeight + 1));
      assert.equal(await related.getAttribute('data-suggestions'), 'true');
      assert.equal(await page.locator('.mapped-workspace[data-active-panel="model"]').count(), 1);
      await checkPopupBounds(related, objective);
      if (output) await page.screenshot({ path: resolve(output, label + '-related-confirmation.png') });
      await page.getByRole('button', { name: 'Decline suggestion' }).click();
      await objective.getByRole('cell', { name: /^Map output cell: C38/ }).waitFor();
      await objective.locator('th[data-review]').waitFor();
      if (output) await configuration.screenshot({ path: resolve(output, label + '-related-review.png') });
      await page.getByRole('button', { name: 'Undo mapping change' }).click();
      await objective.getByRole('cell', { name: /^Map output cell: C47/ }).waitFor();

      if (width === 1440) {
        const outputCells = page.getByRole('table', { name: 'Objectives and Outputs' });
        await outputCells.getByRole('cell', { name: /^Map output cell: C47/ }).click();
        await outputCells.getByRole('cell', { name: /^Map output cell: C19/ }).click({ modifiers: ['Shift'] });
        await page.getByRole('cell', { name: /^C38 / }).click();
        await page.getByRole('cell', { name: /^C39 / }).click({ modifiers: ['Shift'] });
        await page.getByText('Review batch assignments').waitFor();
        const batch = page.getByRole('dialog', { name: 'Review batch assignments' });
        assert.equal(await batch.getAttribute('data-suggestions'), 'false');
        await checkPopupBounds(batch);
        if (output) await page.screenshot({ path: resolve(output, label + '-batch-related-confirmation.png') });
        await page.getByRole('button', { name: 'Apply batch', exact: true }).click();
        await page.getByRole('button', { name: 'Decline all suggestions' }).click();
        assert.equal(await outputCells.locator('th[data-review]').count(), 2);
        await page.getByRole('button', { name: 'Undo mapping change' }).click();
        assert.equal(await outputCells.locator('th[data-review]').count(), 0);
        await outputCells.getByRole('cell', { name: /^Map output cell: C47/ }).click();
        await outputCells.getByRole('cell', { name: /^Map output cell: C19/ }).click({ modifiers: ['Shift'] });
        await page.getByRole('cell', { name: /^C38 / }).click();
        await page.getByRole('cell', { name: /^C39 / }).click({ modifiers: ['Shift'] });
        await page.getByRole('button', { name: 'Apply batch', exact: true }).click();
        await page.getByRole('checkbox').last().uncheck();
        if (output) await configuration.screenshot({ path: resolve(output, label + '-partial-suggestions.png') });
        await page.getByRole('button', { name: 'Accept selected suggestions' }).click();
        assert.equal(await outputCells.locator('th[data-review]').count(), 1);
        await outputCells.getByRole('rowheader', { name: /^Output label 1: Total cost/ }).waitFor();
        await page.getByRole('button', { name: 'Undo mapping change' }).click();
        await objective.getByRole('cell', { name: /^Map output cell: C38/ }).waitFor();
        assert.equal(await outputCells.locator('th[data-review]').count(), 2);
        await page.getByRole('button', { name: 'Undo mapping change' }).click();
        await outputCells.getByRole('cell', { name: /^Map output cell: C47/ }).waitFor();
      }

      const scenarios = page.getByRole('table', { name: 'Uncertain Variables and Scenarios' });
      const secondCells = process.env.SCENARIO_SECOND_INPUTS?.split(',') ?? ['I9', 'I10', 'I11', 'I12'];
      const inputAddress = label === 'original' ? 'B8' : secondCells[0];
      const [firstInput, secondInput, thirdInput] = label === 'original' ? ['B8', 'B9', 'B10'] : secondCells;
      const slot = (address) => scenarios.getByRole('cell', { name: new RegExp('^Variable input for .*: ' + address + ' ·') });
      const sourceCell = (address) => page.locator('.sheet-grid').getByRole('cell', { name: new RegExp('^' + address + ' ') });
      const declineSuggestions = async () => {
        const decline = page.getByRole('button', { name: /^Decline (all suggestions|suggestion)$/ });
        if (await decline.count()) await decline.click();
      };
      await slot(thirdInput).click();
      await sourceCell('B16').click();
      await declineSuggestions();
      await slot('B16').waitFor();
      await slot(firstInput).click();
      await slot(secondInput).click({ modifiers: ['Shift'] });
      await sourceCell(secondInput).click();
      await sourceCell(thirdInput).click({ modifiers: ['Shift'] });
      await page.getByText('Review batch assignments').waitFor();
      await page.keyboard.press('Escape');
      await slot(firstInput).waitFor();
      await slot(firstInput).click();
      await slot(secondInput).click({ modifiers: ['Shift'] });
      await sourceCell(secondInput).click();
      await sourceCell(thirdInput).click({ modifiers: ['Shift'] });
      await page.getByRole('button', { name: 'Apply batch', exact: true }).click();
      if (label === 'second' && firstInput === 'B9') {
        const dialog = page.getByRole('dialog', { name: 'Suggested mappings' });
        const variableSuggestions = dialog.getByRole('checkbox', { name: /^Accept label/ });
        const scenarioSuggestions = dialog.getByRole('checkbox', { name: /^Accept scenario assumption/ });
        assert.equal(await variableSuggestions.count(), 2);
        assert.equal(await scenarioSuggestions.count(), 6);
        if (output) {
          await page.setViewportSize({ width: 1440, height: 1000 });
          await dialog.screenshot({ path: resolve(output, 'combined-suggestions.png') });
          await page.setViewportSize({ width, height: 900 });
        }
        await variableSuggestions.first().uncheck();
        assert.equal(await scenarioSuggestions.count(), 3);
        await scenarioSuggestions.last().uncheck();
        await dialog.getByRole('button', { name: 'Accept selected suggestions' }).click();
        const firstRow = slot(secondInput).locator('..');
        const secondRow = slot(thirdInput).locator('..');
        assert.equal(await firstRow.locator('td[data-review]').count(), 3);
        assert.equal(await secondRow.locator('td[data-review]').count(), 1);
        await page.getByRole('button', { name: 'Confirm Configuration' }).click();
        await page.getByRole('alert').filter({ hasText: 'Resolve the highlighted mapping relationships' }).waitFor();
        await secondRow.locator('td[data-review]').click();
        await page.getByRole('button', { name: 'Keep current assumption' }).click();
        assert.equal(await secondRow.locator('td[data-review]').count(), 0);
        await page.getByRole('button', { name: 'Undo mapping change' }).click();
        assert.equal(await secondRow.locator('td[data-review]').count(), 1);
        await page.getByRole('button', { name: 'Undo mapping change' }).click();
        assert.equal(await slot(firstInput).count(), 0);
      }
      await declineSuggestions();
      await slot(thirdInput).waitFor();
      assert.equal(await slot(firstInput).count(), 0);
      if (output) await configuration.screenshot({ path: resolve(output, label + '-successful-input-shift.png') });
      await page.getByRole('button', { name: 'Undo mapping change' }).click();
      await slot(firstInput).waitFor();
      await page.getByRole('button', { name: 'Undo mapping change' }).click();
      await slot(thirdInput).waitFor();
      await scenarios.getByRole('rowheader', { name: /^Label for Sales demand growth:/ }).click();
      await page.getByText(/Select an Excel text cell/).waitFor();
      await page.keyboard.press('Escape');
      assert.equal(await scenarios.locator('[aria-selected="true"]').count(), 0);
      await scenarios.getByRole('rowheader', { name: /^Label for Sales demand growth:/ }).click();
      await page.getByRole('button', { name: 'Clear mapping' }).click();
      assert.equal(await scenarios.locator('td[data-review][data-mapping-id="scenarios:1:1"]').count(), 1);


      await scenarios.getByRole('cell', { name: new RegExp('^Variable input for ' + inputAddress + ':') }).click();
      await page.locator('.sheet-grid').getByRole('cell', { name: new RegExp('^' + inputAddress + ' ') }).click();
      await page.getByRole('button', { name: 'Accept suggestion', exact: true }).click();
      await scenarios.getByRole('rowheader', { name: /^Label for Sales demand growth:/ }).waitFor();
      if (width === 1440) {
        await drag(page, scenarios.getByRole('cell', { name: /^Sales demand growth for Likely case:/ }),
          scenarios.getByRole('cell', { name: /^Fixed cost price growth for Likely case:/ }));
        assert.equal(await scenarios.locator('[data-range]').count(), 4);
        await page.keyboard.press('Escape');
      }
      await scenarios.getByRole('columnheader', { name: /^Scenario name 1: Likely case/ }).click();
      if (label === 'original') await page.getByLabel('Worksheet', { exact: true }).selectOption('Scenario Summary');
      const columns = label === 'original' ? ['E6', 'E8', 'E9'] : [secondCells[0], secondCells[2], secondCells[3]];
      await page.getByRole('cell', { name: new RegExp('^' + columns[0] + ' ') }).click();
      await page.getByRole('cell', { name: new RegExp('^' + columns[1] + ' ') }).click({ modifiers: ['Shift'] });
      await page.getByRole('alert').filter({ hasText: 'same number' }).waitFor();
      if (width === 1440) await drag(page, page.getByRole('cell', { name: new RegExp('^' + columns[0] + ' ') }),
        page.getByRole('cell', { name: new RegExp('^' + columns[2] + ' ') }));
      else await page.getByRole('cell', { name: new RegExp('^' + columns[2] + ' ') }).click({ modifiers: ['Shift'] });
      await page.getByText('Review batch assignments').waitFor();
      assert.equal(await page.locator('.mapping-preview tbody tr').count(), 4);
      if (output) await configuration.screenshot({ path: resolve(output, label + '-selection.png') });
      await page.getByRole('button', { name: 'Apply batch' }).click();
      await page.getByText(/Configuration requires review/).waitFor();
      await editMappings();
      await page.getByRole('button', { name: 'Confirm Configuration' }).click();
      await page.getByText('Configuration confirmed').waitFor({ state: 'attached' });
      await assertConfirmedLayout();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'Wide configuration tables must scroll internally on ' + width + 'px screens.');
      assert.deepEqual(errors, []);
      if (output) await page.screenshot({ path: resolve(output, label + '-confirmed-workspace.png'), fullPage: true });
      if (width === 1440) {
        await page.setViewportSize({ width: 1024, height: 820 });
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth
          ? [...document.querySelectorAll('main, main *')].filter((node) => node.getBoundingClientRect().right > innerWidth + 1)
            .slice(0, 15).map((node) => [node.tagName, String(node.className), node.getBoundingClientRect().right])
          : []);
        assert.deepEqual(overflow, [], 'The resized layout must fit after responsive chart layout.');
        if (output) await page.screenshot({ path: resolve(output, 'narrow-desktop.png') });
        await page.setViewportSize({ width, height: 900 });
      }
      await editMappings();
      await decisions.getByRole('button', { name: /Remove decision variable/ }).click();
      assert.equal(await decisions.locator('tbody tr').count(), 0);
      await assertDependentPanels(false);
      await page.getByRole('button', { name: 'Undo mapping change' }).click();
      assert.equal(await decisions.locator('tbody tr').count(), 1);
      await editMappings();
      await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Project (.json)' }).click()]);
      await page.getByText('Project download started').waitFor();
      const originalMapping = payload.workspace.mapping;
      const single = { ...payload, workspace: { ...payload.workspace, confirmed: false, edits: [],
        mapping: { ...originalMapping, primaryChosen: false, secondary: [] } } };
      const openBytes = async (name, buffer) => {
        const [picker] = await Promise.all([page.waitForEvent('filechooser'), button('Open Project (.json)').click()]);
        await picker.setFiles({ name, mimeType: 'application/json', buffer });
        await page.getByText('Project opened').waitFor();
      };
      await openBytes('single-output.json', Buffer.from(JSON.stringify(single)));
      const objectivesTable = page.getByRole('table', { name: 'Objectives and Outputs' });
      assert.equal(await objectivesTable.getByRole('radio', { checked: true }).count(), 1);
      assert.ok(await objectivesTable.getByRole('radio', { checked: true }).isDisabled());
      if (output) await objectivesTable.screenshot({ path: resolve(output, label + '-automatic-primary.png') });
      await button('Confirm Configuration').click();
      await results.locator('output[data-value="1224000"]').waitFor();
      const assumption = originalMapping.scenarios[1].sources[JSON.stringify([
        originalMapping.variables[0].input.sheet, originalMapping.variables[0].input.cell,
      ])];
      await modelControl.click();
      const correct = async (ref, value) => {
        await page.getByLabel('Worksheet', { exact: true }).selectOption(ref.sheet);
        await page.locator('.sheet-grid [data-cell="' + ref.cell + '"]').click();
        await page.getByLabel('Formula / value').fill(value);
        assert.ok(await analysisExport.isDisabled());
        await button('Confirm Model Corrections').click();
      };
      await correct(assumption, '0.03');
      assert.ok(await analysisExport.isEnabled());
      assert.equal(await button('Refresh analysis').count(), 0);
      assert.equal((await currentOutputs())[0], 1224000);
      const updatedScenario = await primary.locator('.what-if-reference').evaluateAll((nodes) =>
        nodes.map((node) => Number(node.dataset.value)));
      if (correctedCases[label] !== undefined) assert.ok(updatedScenario.includes(correctedCases[label]));
      assert.ok(!updatedScenario.includes(-1454400));
      await page.getByText('Configuration confirmed').waitFor();
      if (output) await page.screenshot({ path: resolve(output, label + '-automatic-refresh.png'), fullPage: true });
      const [correctedSave] = await Promise.all([page.waitForEvent('download'), button('Save Project (.json)').click()]);
      const correctedBytes = await readFile(await correctedSave.path());
      const savedSingle = JSON.parse(correctedBytes);
      assert.equal(savedSingle.workspace.mapping.primaryChosen, true);
      assert.equal(savedSingle.workspace.confirmed, true);
      await openBytes('confirmed-single-output.json', correctedBytes);
      await configurationPanelToggle.click();
      assert.equal(await objectivesTable.getByRole('radio', { checked: true }).count(), 1);
      await correct(originalMapping.variables[0].input, '0.05');
      assert.ok(await analysisExport.isEnabled());
      assert.equal(Number(await sliders.first().inputValue()), .05);
      assert.equal((await currentOutputs())[0], 714000);
      if (label === 'original') {
        await correct(originalMapping.objective.cells[0], '=1+2');
        assert.ok(await panel('De-risking Analysis').isDisabled());
        assert.ok(await decisionPanel.isEnabled());
        await decisionPanel.click();
        await machineTrial.waitFor();
        assert.ok(await decisionResults.isHidden());
        if (await modelControl.getAttribute('aria-pressed') === 'false') await modelControl.click();
        await correct(originalMapping.objective.cells[0],
          '=' + originalMapping.variables[0].input.cell + '/(' + originalMapping.inputs[0].input.cell + '-3)');
        const validOriginal = await originalDecision.getAttribute('data-samples');
        await machineTrial.press('ArrowLeft');
        await decisionResults.getByRole('alert').filter({ hasText: 'Adjust the alternative' }).waitFor();
        assert.equal(await alternativeDecision.count(), 0);
        assert.equal(await originalDecision.getAttribute('data-samples'), validOriginal);
      }
      await correct(originalMapping.objective.label, '123');
      await page.getByRole('alert').filter({ hasText: 'Review configuration' }).waitFor();
      await assertDependentPanels(false);
      assert.ok(await analysisExport.isDisabled());
      assert.equal(await results.locator('output').count(), 0);
      page.once('dialog', (dialog) => dialog.accept());
      await page.reload({ waitUntil: 'domcontentloaded' });
      if (label === 'original') {
        const original = payload.workspace.mapping;
        const { sheet } = original.inputs[0].input;
        const ref = (cell) => ({ sheet, cell });
        const multiple = { ...single, workspace: { ...single.workspace,
          edits: [{ ...ref('A1'), value: 'Unit cost' }, { ...ref('A2'), value: 10.5 }],
          mapping: { ...single.workspace.mapping, inputs: [...original.inputs, { input: ref('A2'), label: ref('A1') }] },
        } };
        await openBytes('two-decisions.json', Buffer.from(JSON.stringify(multiple)));
        await button('Confirm Configuration').click();
        await assertConfirmedLayout();
        await decisionPanel.click();
        assert.equal(await decisionInputs.getByRole('slider').count(), 2);
        assert.equal(await decisionInputs.locator('.decision-legend').count(), 1);
        assert.equal(await decisionInputs.locator('.decision-dial-heading').nth(1).locator('.decision-legend').count(), 0);
        const continuous = decisionInputs.getByRole('slider', { name: 'Unit cost alternative dial' });
        assert.deepEqual(await continuous.locator('.decision-dial-ticks line').evaluateAll((ticks) =>
          ticks.map((tick) => Number(tick.dataset.value))), [6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
        const increase = decisionInputs.getByRole('button', { name: 'Increase Unit cost' });
        await increase.click();
        assert.ok(Math.abs(Number(await continuous.getAttribute('aria-valuenow')) - 10.7) < 1e-8);
        const upper = decisionInputs.getByRole('spinbutton', { name: 'Unit cost Maximum' });
        await upper.fill('55.75'); await upper.press('Enter');
        await increase.click();
        assert.ok(Math.abs(Number(await continuous.getAttribute('aria-valuenow')) - 11.7) < 1e-8);
        await button('Reset alternative decision').click();
        assert.equal(await continuous.getAttribute('aria-valuenow'), '10.5');
        await Promise.all([page.waitForEvent('download'), button('Save Project (.json)').click()]);
        const legacy = { ...payload, version: 2, workspace: { ...payload.workspace, mapping: { ...original,
          inputs: [...original.inputs, { input: ref('D43'), label: ref('D42') }],
          objective: { cells: [ref('C39'), ref('D39')], label: ref('A39') },
          alternatives: ['C43', 'D43'].map((cell, slot) => ({
            slot, name: null, sources: { [JSON.stringify([sheet, cell])]: ref(cell) },
          })),
        } } };
        const [oldFile] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open Project (.json)' }).click()]);
        await oldFile.setFiles({ name: 'legacy.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacy)) });
        await page.getByRole('heading', { name: 'Review the proposed decision' }).waitFor();
        assert.ok(await page.getByRole('button', { name: 'Save Project (.json)' }).isDisabled());
        await page.getByRole('button', { name: /^Alternative 1 / }).click();
        assert.ok(await workspaceViews.getByRole('button', { name: 'Scenario Results', exact: true }).isDisabled());
        const [savedMigration] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Project (.json)' }).click()]);
        const migrated = JSON.parse(await readFile(await savedMigration.path()));
        assert.equal(migrated.version, 3);
        assert.deepEqual(migrated.workspace.legacyMapping, legacy.workspace.mapping);
        assert.equal(migrated.workspace.mapping.inputs.length, 1);
        await page.getByText('Project download started').waitFor();
      }
      await page.close();
      process.stdout.write(label + ' mapped workflow and both exports passed at ' + width + 'px\n');
    }
  } finally { await browser.close(); }
}
check().catch((error) => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
