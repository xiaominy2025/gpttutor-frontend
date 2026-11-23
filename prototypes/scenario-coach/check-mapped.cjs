const assert = require('node:assert/strict');
const { readFile, mkdir } = require('node:fs/promises');
const { resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
async function drag(page, first, last) {
  await last.scrollIntoViewIfNeeded();
  await first.scrollIntoViewIfNeeded();
  const a = await first.boundingBox(), b = await last.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}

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
      await page.locator('input[type="file"][accept=".xlsx"]').setInputFiles(filename);
      await page.getByText(/Configuration requires review/).waitFor();
      const decisions = page.getByRole('table', { name: 'Decision Variables' });
      assert.equal(await decisions.locator('tbody tr').count(), 1);
      assert.equal(await decisions.getByRole('button').count(), 0);
      assert.equal(await decisions.getByRole('columnheader').count(), 2);
      assert.equal(await page.getByRole('table', { name: 'Uncertain Variables and Scenarios' }).getByRole('rowheader').count(), 4);
      assert.equal(await page.getByRole('table', { name: 'Uncertain Variables and Scenarios' })
        .getByText('Unit price growth', { exact: true }).count(), 1);
      assert.equal(await page.getByRole('button', { name: 'Upload Excel' }).count(), 1);
      const workspaceViews = page.getByRole('group', { name: 'Workbook views' });
      assert.equal(await workspaceViews.getByRole('button').count(), 4);
      assert.equal(await page.locator('.output-panel').getByRole('group', { name: 'Workbook views' }).count(), 0);
      if (width === 1440) {
        const nav = await workspaceViews.boundingBox();
        const upload = await page.getByRole('button', { name: 'Upload Excel' }).boundingBox();
        const left = await page.locator('.configuration-panel').boundingBox();
        const right = await page.locator('.output-panel > section').boundingBox();
        assert.equal(nav.x, right.x);
        assert.equal(upload.x, left.x);
        assert.equal(left.y, right.y);
        assert.ok(Math.abs(upload.y - nav.y) < 10);
        if (output) await page.screenshot({ path: resolve(output, 'workspace-navigation.png') });
      }
      assert.equal(await page.getByRole('button', { name: 'Edit Mappings' }).evaluate((element) => element.offsetWidth), 44);
      assert.equal(await decisions.getByText('Output slot').count(), 0);
      if (output) await page.locator('.configuration-panel')
        .screenshot({ path: resolve(output, label + '-configuration.png') });
      if (output) await decisions.screenshot({ path: resolve(output, label + '-decision-variables.png') });
      if (output) await page.getByRole('table', { name: 'Objectives and Outputs' })
        .screenshot({ path: resolve(output, label + '-objectives.png') });
      assert.ok(await page.getByRole('button', { name: 'Scenario Results', exact: true }).isDisabled());
      await page.getByRole('button', { name: 'Edit Mappings' }).click();
      await page.getByRole('radio', { name: 'Make Profit change primary' }).check();
      const radio = await page.getByRole('radio', { name: 'Make Profit change primary' }).boundingBox();
      assert.equal(radio.width, 17);
      assert.equal(radio.height, 17);
      if (output) await page.getByRole('table', { name: 'Objectives and Outputs' })
        .screenshot({ path: resolve(output, label + '-compact-primary.png') });
      await page.getByRole('button', { name: 'Edit Mappings' }).click();
      await page.getByRole('button', { name: 'Confirm Configuration' }).click();
      if (!await page.getByText('Configuration confirmed').count())
        assert.fail(await page.getByRole('alert').allTextContents());
      await page.getByRole('cell', { name: '1,224,000', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Decision Exploration', exact: true }).click();
      await page.getByText(/Comparison across predefined alternatives is unavailable/).waitFor();
      const machineTrial = page.locator('.uncertainty').filter({ hasText: 'Additional machine' }).getByLabel('Trial value');
      await machineTrial.fill('0');
      await machineTrial.press('Enter');
      await page.getByText(/Live Profit change: 81,600/).waitFor();
      await page.getByRole('button', { name: 'Reset exploration' }).click();
      assert.equal(await machineTrial.inputValue(), '4');
      await page.getByRole('button', { name: 'Sensitivity', exact: true }).click();
      await page.getByRole('img', { name: /Objective curves/ }).waitFor();
      await page.getByLabel(/Sales demand growth slider/).fill('0.08');
      await page.getByText(/Live Profit change/).waitFor();
      await page.getByRole('button', { name: 'Reset exploration' }).click();
      assert.equal(Number(await page.getByLabel(/Sales demand growth slider/).inputValue()), 0.06);
      await page.getByRole('button', { name: 'Economic Model', exact: true }).click();
      if (label === 'original') await page.getByLabel('Worksheet', { exact: true }).selectOption('Capital planning economic model');
      await page.getByRole('cell', { name: /^C35 / }).click();
      assert.equal(await page.getByLabel("Formula / value").getAttribute('readonly'), '');
      await page.getByRole('button', { name: 'Edit Mappings' }).click();
      assert.ok(await page.getByRole('button', { name: 'Correct Model' }).isDisabled());
      await page.getByRole('button', { name: 'Edit Mappings' }).click();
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
        const resizedRight = await page.locator('.output-panel > section').boundingBox();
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
      await page.getByRole('button', { name: 'Correct Model' }).click();
      assert.ok(await page.getByRole('button', { name: 'Edit Mappings' }).isDisabled());
      assert.ok(await page.getByRole('button', { name: 'Confirm Configuration' }).isDisabled());
      if (width === 1440) {
        assert.equal(await divider.getAttribute('aria-valuenow'), '25');
        await divider.focus(); await page.keyboard.press('ArrowRight');
        assert.equal(await divider.getAttribute('aria-valuenow'), '28');
      }
      await page.locator('.sheet-grid td[data-cell="B47"]').click();
      await page.getByLabel('Formula / value').fill('Revised profit label');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('table', { name: 'Objectives and Outputs' })
        .getByRole('rowheader', { name: /^Output label 1: Revised profit label/ }).waitFor();
      await page.getByRole('button', { name: 'Undo model correction' }).click();
      await page.getByRole('cell', { name: /^C35 / }).click();
      if (output) await page.screenshot({ path: resolve(output, label + '-expanded-correction.png') });
      await page.getByLabel('Formula / value').fill('=NOT_SUPPORTED(1)');
      await page.getByRole('button', { name: 'Confirm Model Corrections' }).click();
      await page.locator('.model-confirm [role="alert"]').waitFor();
      assert.equal(await page.getByRole('button', { name: 'Correct Model' }).getAttribute('aria-pressed'), 'true');
      await page.keyboard.press('Escape');
      await page.getByLabel("Formula / value").fill('=B35*1.02+1000');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      assert.equal(await page.getByText(/Analysis is stale/).count(), 0);
      await page.getByRole('button', { name: 'Undo model correction' }).click();
      assert.equal(await page.getByText(/Analysis is stale/).count(), 0);
      await page.getByLabel('Formula / value').fill('=B35*1.02+2000');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('button', { name: 'Correct Model' }).click();
      await page.getByRole('button', { name: 'Discard corrections' }).click();
      await page.getByRole('cell', { name: /^C35 4,080,000/ }).waitFor();
      await page.getByRole('button', { name: 'Correct Model' }).click();
      await page.getByLabel("Formula / value").fill('=B35*1.02+10000');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('cell', { name: /^C35 4,090,000/ }).waitFor();
      await page.getByRole('cell', { name: 'A1', exact: true }).click();
      await page.getByLabel("Formula / value").fill('V0.3 export validation');
      await page.getByRole('button', { name: 'Apply model edit' }).click();
      await page.getByRole('cell', { name: /^A1 V0.3 export validation/ }).waitFor();
      assert.ok(await page.getByRole('button', { name: 'Scenario Results', exact: true }).isDisabled());
      assert.ok(await page.getByRole('button', { name: 'Save Project' }).isDisabled());
      await page.getByRole('button', { name: 'Correct Model' }).click();
      await page.getByRole('group', { name: 'Pending model corrections' }).waitFor();
      await page.getByRole('button', { name: 'Continue correcting' }).click();
      await page.getByRole('button', { name: 'Confirm Model Corrections' }).click();
      await page.getByText(/Analysis is stale/).waitFor();
      await page.getByText('Configuration confirmed').waitFor();
      if (width === 1440) assert.equal(await divider.getAttribute('aria-valuenow'), priorSplit);
      if (output) await page.screenshot({ path: resolve(output, label + '-restored-workspace.png') });
      await page.getByRole('button', { name: 'Refresh analysis' }).click();

      for (const [control, suffix] of [['Export Excel Model', 'model'], ['Export Complete Analysis', 'analysis']]) {
        const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: control }).click()]);
        if (output) await download.saveAs(resolve(output, label + '-' + suffix + '.xlsx'));
      }
      const [project] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Project' }).click()]);
      const bytes = await readFile(await project.path());
      const payload = JSON.parse(bytes);
      assert.equal(payload.version, 3);
      assert.equal(payload.workspace.confirmed, true);
      assert.deepEqual(Buffer.from(payload.file.data, 'base64'), await readFile(filename));
      assert.equal(payload.workspace.edits.length, 2);
      await page.getByRole('button', { name: 'New Project' }).click();
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open Project' }).click()]);
      await chooser.setFiles({ name: 'workspace.json', mimeType: 'application/json', buffer: bytes });
      await page.getByText('Project opened').waitFor();
      await page.getByText('Configuration confirmed').waitFor();
      await page.getByRole('button', { name: 'Scenario Results', exact: true }).click();
      await page.getByRole('cell', { name: '1,224,200', exact: true }).waitFor();

      const configuration = page.locator('.configuration-panel');
      await page.getByRole('button', { name: 'Edit Mappings' }).click();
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
      await page.getByText('Suggested related mappings', { exact: true }).waitFor();
      if (output) await configuration.screenshot({ path: resolve(output, label + '-related-confirmation.png') });
      await page.getByRole('button', { name: 'Decline all suggestions' }).click();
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
        if (output) await configuration.screenshot({ path: resolve(output, label + '-batch-related-confirmation.png') });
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
        const decline = page.getByRole('button', { name: 'Decline all suggestions' });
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
        const dialog = page.getByRole('dialog', { name: 'Suggested related mappings' });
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
      await page.getByRole('button', { name: 'Accept selected suggestions' }).click();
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
      await page.getByRole('button', { name: 'Edit Mappings' }).click();
      await page.getByRole('button', { name: 'Confirm Configuration' }).click();
      await page.getByText('Configuration confirmed').waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'Wide configuration tables must scroll internally on ' + width + 'px screens.');
      assert.deepEqual(errors, []);
      if (output) await page.screenshot({ path: resolve(output, label + '-v03-results.png'), fullPage: true });
      if (width === 1440) {
        await page.setViewportSize({ width: 1024, height: 820 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (output) await page.screenshot({ path: resolve(output, 'narrow-desktop.png') });
        await page.setViewportSize({ width, height: 900 });
      }
      await page.getByRole('button', { name: 'Edit Mappings' }).click();
      await decisions.getByRole('button', { name: /Remove decision variable/ }).click();
      assert.equal(await decisions.locator('tbody tr').count(), 0);
      await page.getByRole('button', { name: 'Undo mapping change' }).click();
      assert.equal(await decisions.locator('tbody tr').count(), 1);
      await page.getByRole('button', { name: 'Edit Mappings' }).click();
      await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Project' }).click()]);
      await page.getByText('Project download started').waitFor();
      if (label === 'original') {
        const original = payload.workspace.mapping;
        const { sheet } = original.inputs[0].input;
        const ref = (cell) => ({ sheet, cell });
        const legacy = { ...payload, version: 2, workspace: { ...payload.workspace, mapping: { ...original,
          inputs: [...original.inputs, { input: ref('D43'), label: ref('D42') }],
          objective: { cells: [ref('C39'), ref('D39')], label: ref('A39') },
          alternatives: ['C43', 'D43'].map((cell, slot) => ({
            slot, name: null, sources: { [JSON.stringify([sheet, cell])]: ref(cell) },
          })),
        } } };
        const [oldFile] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Open Project' }).click()]);
        await oldFile.setFiles({ name: 'legacy.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacy)) });
        await page.getByRole('heading', { name: 'Review the proposed decision' }).waitFor();
        assert.ok(await page.getByRole('button', { name: 'Save Project' }).isDisabled());
        await page.getByRole('button', { name: /^Alternative 1 / }).click();
        assert.ok(await page.getByRole('button', { name: 'Scenario Results', exact: true }).isDisabled());
        const [savedMigration] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save Project' }).click()]);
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
