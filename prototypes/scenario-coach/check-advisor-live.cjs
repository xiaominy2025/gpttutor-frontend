const assert = require('node:assert/strict');
const { appendFile, mkdir, readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { zipSync, strToU8 } = require('fflate');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

function syntheticProject(supplier) {
  const sheet = supplier ? 'Supplier cost' : 'Support staffing';
  const names = supplier ? ['Adverse', 'Reference', 'Favorable'] : ['Quiet', 'Typical', 'Surge'];
  const conditions = supplier ? [1, 2, 3] : [180, 300, 480];
  const baseDecision = supplier ? 10 : 100;
  const ref = (cell) => ({ sheet, cell });
  const text = (r, value) => `<c r="${r}" t="inlineStr"><is><t>${value}</t></is></c>`;
  const value = (r, number, formula = '') => `<c r="${r}">${formula ? '<f>' + formula + '</f>' : ''}<v>${number}</v></c>`;
  const xml = {
    'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet r:id="rId1" name="' + sheet + '" sheetId="1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + [
      [text('A1', supplier ? 'Delivery disruption index' : 'Ticket volume'), value('B1', conditions[1]),
        ...names.map((name, i) => text('DEF'[i] + '1', name))],
      [text('A2', supplier ? 'Order share with primary supplier' : 'Scheduled support hours'), value('B2', baseDecision),
        ...conditions.map((condition, i) => value('DEF'[i] + '2', condition))],
      [text('A3', supplier ? 'Operating cost' : 'Net service cost'), supplier
        ? value('B3', 98, '(B1-2)*(B1-3)*(72+(10-B2)*7.5)/2-(B1-1)*(B1-3)*(98+(10-B2)*3.5)+(B1-1)*(B1-2)*(190-(10-B2)*22)/2')
        : value('B3', 2800, 'B2*28-MIN(0,B2*3-B1)*19')],
    ].map((row, index) => `<row r="${index + 1}">${row.join('')}</row>`).join('') + '</sheetData></worksheet>',
  };
  const data = Buffer.from(zipSync(Object.fromEntries(Object.entries(xml).map(([name, part]) => [name, strToU8(part)])))).toString('base64');
  return { application: 'engent-labs-scenario-coach', version: 3, file: { name: 'Synthetic ' + sheet + '.xlsx', data },
    workspace: { confirmed: true, edits: [], reference: 1, mapping: {
      variables: [{ input: ref('B1'), label: ref('A1') }], inputs: [{ input: ref('B2'), label: ref('A2') }],
      scenarios: ['D', 'E', 'F'].map((column) => ({ name: ref(column + '1'), sources: { [JSON.stringify([sheet, 'B1'])]: ref(column + '2') } })),
      direction: 'min', objective: { label: ref('A3'), cells: [ref('B3')] }, secondary: [], primaryChosen: true,
    } } };
}

async function check() {
  assert.equal(process.env.SCENARIO_LIVE_EVAL, '1', 'Enable only for an authorized shared evaluation.');
  const output = process.env.SCENARIO_EXPORT_TEST_DIR;
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server'] });
  try {
    if (process.argv[2] === 'replay') {
      const rows = (await readFile(process.env.SCENARIO_ADVISOR_REPLAY_FILE, 'utf8')).trim().split(/\r?\n/).map(JSON.parse);
      const { facts, businessContext } = rows.find(({ id }) => id === 'capital-liquidity');
      const page = await browser.newPage();
      await page.goto(process.env.SCENARIO_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
      const result = await page.evaluate(async (evidence) => {
        const response = await fetch('/api/scenario/management-perspective', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(evidence),
        });
        return { status: response.status, ...(await response.json()) };
      }, { facts, businessContext });
      assert.equal(result.status, 200, result.error);
      await appendFile(resolve(output, 'live-advisor.jsonl'), JSON.stringify({
        id: 'capital-liquidity-identical-context', facts, businessContext, ...result,
      }) + '\n');
      console.log('capital-liquidity-identical-context', result.usage);
      return;
    }
    for (const [id, workbook, alternative, context] of [
      ['capital-baseline', process.env.SCENARIO_REFERENCE_WORKBOOK, false, ''],
      ['capital-liquidity', process.env.SCENARIO_REFERENCE_WORKBOOK, true, 'The company prioritizes profitable growth while preserving liquidity. Customer commitments are reviewed monthly. Leasing may be available, but terms are unverified.'],
      ['revised-capital-alternative', process.env.SCENARIO_SECOND_WORKBOOK, true, ''],
      ['staffing', null, false, 'Keep service interruptions low while controlling weekly staffing costs. Shift schedules can be revised weekly. An overtime agreement is being explored.'],
      ...(process.argv[2] === 'supplier' ? [['supplier', null, true, 'A backup supplier requires qualification.']] : []),
    ].filter(([id]) => !process.argv[2] || process.argv[2] === id)) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
      await page.goto(process.env.SCENARIO_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
      if (workbook) {
        await page.locator('input[accept=".xlsx"]').setInputFiles(workbook);
        await page.getByRole('radio', { name: 'Make Profit change primary' }).check();
        await page.getByRole('button', { name: 'Confirm Configuration' }).click();
      } else {
        await page.locator('input[accept=".json"]').setInputFiles({ name: 'synthetic.scenario.json', mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(syntheticProject(id === 'supplier'))) });
        const status = page.getByText('Project opened').or(page.getByRole('alert')).first();
        await status.waitFor();
        assert.equal(await status.innerText(), 'Project opened');
      }
      const toolbar = page.getByRole('group', { name: 'Workbook views' });
      if (alternative) {
        await toolbar.getByRole('button', { name: 'De-risking Analysis', exact: true }).click();
        const dial = page.locator('#decision-input-content').getByRole('slider');
        for (let step = 0; step < (id === 'supplier' ? 10 : 2); step++) await dial.press('ArrowLeft');
        if (id === 'supplier') assert.ok(Math.abs(Number(await dial.getAttribute('aria-valuenow')) - 8) < 1e-9);
      }
      let requests = 0;
      page.on('request', (request) => { if (request.url().endsWith('/api/scenario/management-perspective')) requests++; });
      await toolbar.getByRole('button', { name: 'Decision Advisor' }).click();
      const discoverInsights = await page.locator('.advisor-question').allTextContents();
      if (process.env.SCENARIO_CAPTURE_INSIGHTS === '1') {
        await appendFile(resolve(output, 'discover-insights.jsonl'), JSON.stringify({ id, discoverInsights }) + '\n');
        await page.close();
        continue;
      }
      const panel = page.locator('#management-perspective-content');
      if (context) await panel.getByRole('textbox', { name: 'Strategic objectives or business context (optional)' }).fill(context);
      await panel.getByRole('textbox', { name: 'Your Management Actions' })
        .fill('Review the critical business signal before changing the commitment.');
      assert.equal(requests, 0);
      const pending = page.waitForResponse((response) => response.url().endsWith('/api/scenario/management-perspective'));
      await panel.getByRole('button', { name: 'Generate AI Advice' }).click();
      const response = await pending;
      const result = await response.json();
      assert.ok(response.ok(), id + ' ' + response.status() + ': ' + result.error);
      assert.ok(result.narrative && result.usage);
      assert.equal(Boolean(result.cached), false);
      assert.ok(result.usage.inputTokens > 0 && result.usage.outputTokens > 0);
      if (process.env.SCENARIO_EXPECTED_PROMPT_FINGERPRINT) {
        assert.equal(result.promptFingerprint, process.env.SCENARIO_EXPECTED_PROMPT_FINGERPRINT);
      }
      const evidence = response.request().postDataJSON();
      assert.deepEqual(Object.keys(evidence).sort(), ['businessContext', 'facts', 'selection']);
      assert.equal(Boolean(evidence.facts.alternative), alternative);
      if (id === 'supplier') {
        assert.deepEqual(evidence.facts.outcomes.map(({ original, alternative }) => [original, Math.round(alternative)]),
          [[72, 87], [98, 105], [190, 146]]);
      }
      if (!result.cached) await appendFile(resolve(output, 'live-advisor.jsonl'), JSON.stringify({ id, ...evidence, ...result }) + '\n');
      await panel.locator('.perspective-narrative').waitFor();
      await panel.screenshot({ path: resolve(output, id + '-management-perspective.png') });
      assert.equal(requests, 1);
      if (process.env.SCENARIO_REPEAT_GENERATION === '1') {
        const waitForSecond = page.waitForResponse((reply) => reply.url().endsWith('/api/scenario/management-perspective'));
        await panel.getByRole('button', { name: 'Generate AI Advice' }).click();
        await assert.doesNotReject(() => panel.locator('.perspective-narrative').waitFor({ state: 'hidden' }));
        const second = await waitForSecond;
        const subsequent = await second.json();
        assert.ok(second.ok(), subsequent.error);
        assert.equal(second.request().postData(), response.request().postData());
        assert.equal(Boolean(subsequent.cached), false);
        assert.ok(subsequent.usage.inputTokens > 0 && subsequent.usage.outputTokens > 0);
        assert.equal(result.configurationFingerprint, subsequent.configurationFingerprint);
        assert.equal(requests, 2);
        await appendFile(resolve(output, 'live-advisor.jsonl'), JSON.stringify({ id: id + '-repeat', ...evidence, ...subsequent }) + '\n');
        console.log(id + '-repeat', subsequent.usage, { cached: Boolean(subsequent.cached) });
      }
      await page.screenshot({ path: resolve(output, id + '-live-advisor.png'), fullPage: true });
      console.log(id, result.usage, { cached: Boolean(result.cached) });
      await page.close();
    }
  } finally { await browser.close(); }
}

check().catch((error) => { console.error(error); process.exitCode = 1; });
