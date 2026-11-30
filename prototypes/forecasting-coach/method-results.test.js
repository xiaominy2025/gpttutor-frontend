import assert from "node:assert/strict";
import test from "node:test";
import Excel from "exceljs";
import { calculateRun, methodWorksheet } from "./method-results.js";
import { resultWorkbook } from "./excel.js";
import { validateProject, projectApp, defaultHorizons } from "./project.js";

const points = Array.from({ length: 36 }, (_, i) => ({ time: new Date(Date.UTC(2023, i, 1)), value: 100 + i + (i % 12) * 2 }));
const context = { points, cadence: "monthly", headings: { time: "Month", target: "Orders" } };
const run = (method, window = null) => calculateRun(context, { method, approach: method,
  horizon: method === "moving" ? 1 : 6, window, unit: "cases" });

test("worksheet calculations and multi-method XLSX share numeric rows", async () => {
  const output = new Excel.Workbook();
  for (const [method, name, window] of [["moving", "Moving Average", 3], ["trend", "Linear Regression"], ["seasonal", "Seasonal Forecasting"]]) {
    const result = run(method, window);
    const view = methodWorksheet(result);
    assert.equal(view.rows[points.length][view.forecastColumn], result.analysis.predictions[method][0]);
    if (method === "moving") assert.equal(view.rows[3][2], (100 + 103 + 106) / 3);
    if (method === "trend") assert.equal(view.rows[0][3], points[0].value - result.fitted[0]);
    if (method === "seasonal") assert.equal(view.rows[0][2], result.analysis.factors[0].factor);
    resultWorkbook(Excel, result.analysis, points, method, "", "monthly", window, "cases", context.headings,
      { workbook: output, run: result, stats: result.stats, additionalMethod: method !== "moving" });
    assert.equal(output.getWorksheet(name).getRow(points.length + 2).getCell(view.forecastColumn + 1).value,
      result.analysis.predictions[method][0]);
  }
  assert.ok(output.getWorksheet("LR Runs test"));
  assert.ok(output.getWorksheet("SF Seasonal factors"));
  assert.throws(() => run("moving", 50), /unavailable/);
});

test("legacy projects remain readable and completed methods persist without duplicating observations", () => {
  const project = { application: projectApp, version: 1, goal: "", units: "", communication: "",
    data: { source: "sample", worksheet: "History", timeHeading: "Month", targetHeading: "Orders",
      observations: points.map(p => [p.time.toISOString().slice(0, 10), p.value]) },
    settings: { approach: "trend", frequency: "monthly", aggregation: "", windowMode: "auto",
      manualWindow: null, horizons: defaultHorizons } };
  assert.equal(validateProject(project).completedRuns, undefined);
  const completedRuns = ["moving", "trend", "seasonal"].map(method => ({
    method, approach: method, unit: "cases", horizon: method === "moving" ? 1 : 6, window: method === "moving" ? 3 : null
  }));
  assert.deepEqual(validateProject({ ...project, completedRuns, activeMethod: "trend" }).completedRuns, completedRuns);
  assert.throws(() => validateProject({ ...project, completedRuns: [completedRuns[0], completedRuns[0]], activeMethod: "moving" }), /Invalid saved/);
});
