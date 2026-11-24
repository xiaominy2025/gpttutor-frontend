const assert = require('node:assert/strict');
const { appendFile, mkdir, readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { zipSync, strToU8 } = require('fflate');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

function staffingProject() {
  const sheet = 'Support staffing';
  const ref = (cell) => ({ sheet, cell });
  const text = (r, value) => `<c r="${r}" t="inlineStr"><is><t>${value}</t></is></c>`;
  const value = (r, number, formula = '') => `<c r="${r}">${formula ? '<f>' + formula + '</f>' : ''}<v>${number}</v></c>`;
  const xml = {
    'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet r:id="rId1" name="Support staffing" sheetId="1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + [
      [text('A1', 'Ticket volume'), value('B1', 300), text('D1', 'Quiet'), text('E1', 'Typical'), text('F1', 'Surge')],
      [text('A2', 'Scheduled support hours'), value('B2', 100), value('D2', 180), value('E2', 300), value('F2', 480)],
      [text('A3', 'Net service cost'), value('B3', 2800, 'B2*28-MIN(0,B2*3-B1)*19')],
    ].map((row, index) => `<row r="${index + 1}">${row.join('')}</row>`).join('') + '</sheetData></worksheet>',
  };
  const data = Buffer.from(zipSync(Object.fromEntries(Object.entries(xml).map(([name, part]) => [name, strToU8(part)])))).toString('base64');
  return { application: 'engent-labs-scenario-coach', version: 3, file: { name: 'Synthetic support staffing.xlsx', data },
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
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    if (process.argv[2] === 'replay') {
      const rows = (await readFile(process.env.SCENARIO_ADVISOR_REPLAY_FILE, 'utf8')).trim().split(/\r?\n/).map(JSON.parse);
      const { facts, businessContext } = rows.find(({ id }) => id === 'capital-liquidity');
      const page = await browser.newPage();
      await page.goto(process.env.SCENARIO_URL);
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
    ].filter(([id]) => !process.argv[2] || process.argv[2] === id)) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
      await page.goto(process.env.SCENARIO_URL);
      if (workbook) {
        await page.locator('input[accept=".xlsx"]').setInputFiles(workbook);
        await page.getByRole('radio', { name: 'Make Profit change primary' }).check();
        await page.getByRole('button', { name: 'Confirm Configuration' }).click();
      } else {
        await page.locator('input[accept=".json"]').setInputFiles({ name: 'synthetic-staffing.scenario.json', mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(staffingProject())) });
        const status = page.getByText('Project opened').or(page.getByRole('alert')).first();
        await status.waitFor();
        assert.equal(await status.innerText(), 'Project opened');
      }
      const toolbar = page.getByRole('group', { name: 'Workbook views' });
      if (alternative) {
        await toolbar.getByRole('button', { name: 'De-risking Analysis', exact: true }).click();
        const dial = page.locator('#decision-input-content').getByRole('slider');
        await dial.press('ArrowLeft');
        await dial.press('ArrowLeft');
      }
      let requests = 0;
      page.on('request', (request) => { if (request.url().endsWith('/api/scenario/management-perspective')) requests++; });
      await toolbar.getByRole('button', { name: 'Decision Advisor' }).click();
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
      if (process.env.SCENARIO_EXPECTED_PROMPT_FINGERPRINT) {
        assert.equal(result.promptFingerprint, process.env.SCENARIO_EXPECTED_PROMPT_FINGERPRINT);
        assert.equal(Boolean(result.cached), false);
      }
      const evidence = response.request().postDataJSON();
      assert.deepEqual(Object.keys(evidence).sort(), ['businessContext', 'facts']);
      assert.equal(Boolean(evidence.facts.alternative), alternative);
      if (!result.cached) await appendFile(resolve(output, 'live-advisor.jsonl'), JSON.stringify({ id, ...evidence, ...result }) + '\n');
      await panel.locator('.perspective-narrative').waitFor();
      await panel.screenshot({ path: resolve(output, id + '-management-perspective.png') });
      await panel.getByRole('button', { name: 'Generate AI Advice' }).click();
      assert.equal(requests, 1);
      await page.screenshot({ path: resolve(output, id + '-live-advisor.png'), fullPage: true });
      console.log(id, result.usage, { cached: Boolean(result.cached) });
      await page.close();
    }
  } finally { await browser.close(); }
}

check().catch((error) => { console.error(error); process.exitCode = 1; });
