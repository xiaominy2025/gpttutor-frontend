import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { advisorEvidence } from '../advisor-evidence.mjs';
import { directionEvidence } from '../advisor-direction-evidence.mjs';
import { semanticEvidence } from '../advisor-v0693.mjs';
import { buildAdvisorContext } from '../advisor-context.mjs';
import { developmentFixtures } from './v066-cases.mjs';
import { cases as other } from './cases.mjs';
import { cases as oldHoldout } from './v0692-holdout.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

function compare(id, source, context, facts, workbookReview) {
  const detailed = JSON.stringify(directionEvidence(facts, context.businessContext ?? ''));
  const semantic = JSON.stringify(semanticEvidence(facts, context.businessContext ?? ''));
  const focused = JSON.stringify(context);
  return { id, source, ...(workbookReview && { workbookReview }),
    detailedBytes: Buffer.byteLength(detailed), semanticDetailedBytes: Buffer.byteLength(semantic),
    focusedBytes: Buffer.byteLength(focused), context };
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server'] });
const rows = [];
try {
  const page = await browser.newPage();
  await page.goto(process.env.SCENARIO_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const inputs = [
    ['reference-capital', process.env.SCENARIO_REFERENCE_WORKBOOK, '2998115abd77888ab5fc2d3248d81b60f2ee6c428bfcac29338546ec92f0892b',
      false, 'Build capacity progressively while protecting profitability.'],
    ['revised-capital', process.env.SCENARIO_SECOND_WORKBOOK, 'c47a6d41d0c3c3589880ffbe891ba96b32baeb43d670e20d98054da6750a5176',
      true, ''],
  ];
  for (const [id, filename, expectedHash, useAlternative, businessContext] of inputs) {
    const bytes = await readFile(filename);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    assert.equal(sha256, expectedHash, id + ' workbook checksum');
    const result = await page.evaluate(async ({ buffer, useAlternative, businessContext }) => {
      const { readWorkbook } = await import('/workbook.js');
      const { discover } = await import('/discovery.js');
      const { proposedMapping } = await import('/proposed-decision.js');
      const { checkWorkbook } = await import('/workbook-state.js');
      const { createAnalysis } = await import('/mapped-analysis.js');
      const { promoteObjective } = await import('/configuration-review.js');
      const { staticSensitivity } = await import('/current-sensitivity.js');
      const { suggestedDecision } = await import('/de-risking.js');
      const { buildInsights } = await import('/insights.js');
      const { buildAdvisorContext } = await import('/advisor-context.mjs');

      const sheets = readWorkbook(Uint8Array.from(buffer));
      const workbook = checkWorkbook(sheets, []);
      let mapping = proposedMapping(discover(sheets), sheets);
      const primary = mapping.secondary.findIndex(({ label }) => label && workbook.current.get(label) === 'Profit change');
      if (primary >= 0 && (!mapping.objective.label || workbook.current.get(mapping.objective.label) !== 'Profit change')) {
        mapping = promoteObjective(mapping, primary);
      }
      const analysis = createAnalysis(workbook.engine, workbook.sheets, mapping);
      const inspect = ({ sheet, cell }) => workbook.sheets.find(({ name }) => name === sheet)?.cells[cell];
      const decisions = Object.fromEntries(analysis.inputs.map(({ key, title, input }) =>
        [key, suggestedDecision(analysis.alternatives[0].values[key], title, inspect(input)?.format)]));
      if (useAlternative) {
        const machine = analysis.inputs.find(({ title }) => /machine/i.test(title));
        if (!machine || decisions[machine.key].min === null) throw Error('Missing mapped machine decision.');
        decisions[machine.key].value = decisions[machine.key].min;
      }
      const insights = buildInsights(analysis, staticSensitivity(analysis), decisions, inspect);
      const { generationContext, validationFacts } = buildAdvisorContext(insights, { currentFacts: insights.facts, businessContext });
      const described = sheets.some(({ cells }) => Object.values(cells).some(({ value }) =>
        typeof value === 'string' && /^description\s*:/i.test(value.trim())));
      return { generationContext, validationFacts, selection: insights.selection, described, displayedInsights: insights.findings };
    }, { buffer: [...bytes], useAlternative, businessContext });
    rows.push(compare(id, 'verified workbook through Coach calculation and Discover Insights',
      result.generationContext, result.validationFacts, { sha256, labeledDescriptionFound: result.described,
        displayedInsights: result.displayedInsights.map((group) => group.map(({ text }) => text)) }));
    if (process.env.SCENARIO_STAGE2_INPUTS === '1') Object.assign(rows.at(-1), {
      facts: result.validationFacts, selection: result.selection,
    });
  }
} finally { await browser.close(); }

const selected = ['market-upside', 'supplier', 'pricing', 'operating-cost', 'microfilm', 'multiple',
  'pumping-station', 'all-better', 'nonlinear', 'risk-protect', 'risk-capture'];
for (const id of selected) {
  const fixture = [...developmentFixtures, ...other, ...oldHoldout].find((item) => item.id === id);
  const base = fixture.facts;
  const facts = { ...base, exposure: advisorEvidence(base, '').calculated.referenceExposure ?? null };
  if (id === 'multiple') facts.sensitivity = { ...facts.sensitivity, dominant: false };
  const selection = {
    sensitivity: facts.sensitivity ? 'ranked' : 'unavailable',
    nextUncertainty: id === 'multiple' ? 'Delivery delay' : null,
    alternative: facts.alternative ? 'user_selected' : facts.exploration ? 'automatic_screen' : 'none',
  };
  const { generationContext, validationFacts } = buildAdvisorContext({ facts, selection },
    { currentFacts: facts, businessContext: fixture.businessContext });
  rows.push(compare(id, 'synthetic prevalidated facts fixture', generationContext, validationFacts));
  if (process.env.SCENARIO_STAGE2_INPUTS === '1') Object.assign(rows.at(-1), { facts: validationFacts, selection });
}
await writeFile(process.argv[2], JSON.stringify(rows, null, 2) + '\n');
for (const { id, detailedBytes, focusedBytes } of rows) console.log(id, detailedBytes, focusedBytes);
